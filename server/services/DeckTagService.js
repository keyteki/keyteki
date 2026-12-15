const defaultDb = require('../db');

const TagColours = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'];
const MaxTagNameLength = 24;
const MaxTagsPerDeck = 10;
const MaxTagsPerUser = 100;

const TagColumns = 't."Id" AS "id", t."Name" AS "name", t."Colour" AS "colour"';

class DeckTagError extends Error {}

class DeckTagService {
    constructor(db = defaultDb) {
        this.db = db;
    }

    async getTagsForUser(userId) {
        return this.db.query(
            `SELECT ${TagColumns} FROM "Tags" t WHERE t."UserId" = $1 ` +
                'AND EXISTS (SELECT 1 FROM "DeckTags" dt WHERE dt."TagId" = t."Id") ' +
                'ORDER BY lower(t."Name")',
            [userId]
        );
    }

    /**
     * @param {number[]} deckIds
     * @returns {Promise<Map<number, {id: number, name: string, colour: string}[]>>}
     */
    async getTagsForDecks(deckIds) {
        const tagsByDeck = new Map(deckIds.map((id) => [id, []]));

        if (deckIds.length === 0) {
            return tagsByDeck;
        }

        const rows = await this.db.query(
            `SELECT dt."DeckId" AS "deckId", ${TagColumns} FROM "DeckTags" dt ` +
                'JOIN "Tags" t ON t."Id" = dt."TagId" ' +
                'WHERE dt."DeckId" = ANY($1) ORDER BY lower(t."Name")',
            [deckIds]
        );

        for (const { deckId, ...tag } of rows) {
            tagsByDeck.get(deckId)?.push(tag);
        }

        return tagsByDeck;
    }

    async getTagsForDeck(deckId) {
        return (await this.getTagsForDecks([deckId])).get(deckId);
    }

    /**
     * Tags the deck, creating the tag if the user has none with that name in any case
     * @returns {Promise<{id: number, name: string, colour: string}[]>} the deck's tags
     */
    async addTagToDeck(userId, deckId, name, colour) {
        const tagName = typeof name === 'string' ? name.trim() : '';

        if (!tagName || tagName.length > MaxTagNameLength) {
            throw new DeckTagError(`Tags must be 1 to ${MaxTagNameLength} characters long`);
        }

        if (colour !== undefined && !TagColours.includes(colour)) {
            throw new DeckTagError('That is not a tag colour');
        }

        await this.db.transaction(async (client) => {
            await this.lockUserTags(client, userId);
            await this.deleteUnusedUserTags(client, userId);

            const [deck] = await this.db.queryTran(
                client,
                'SELECT (SELECT COUNT(*) FROM "DeckTags" dt WHERE dt."DeckId" = d."Id")::int AS "tagCount" ' +
                    'FROM "Decks" d WHERE d."Id" = $1 AND d."UserId" = $2',
                [deckId, userId]
            );

            if (!deck) {
                throw new DeckTagError('No such deck');
            }

            let [tag] = await this.db.queryTran(
                client,
                'SELECT "Id" FROM "Tags" WHERE "UserId" = $1 AND lower("Name") = lower($2)',
                [userId, tagName]
            );

            if (!tag) {
                const [{ count }] = await this.db.queryTran(
                    client,
                    'SELECT COUNT(*)::int AS "count" FROM "Tags" WHERE "UserId" = $1',
                    [userId]
                );

                if (count >= MaxTagsPerUser) {
                    throw new DeckTagError(`You can have at most ${MaxTagsPerUser} tags`);
                }

                [tag] = await this.db.queryTran(
                    client,
                    'INSERT INTO "Tags" ("UserId", "Name", "Colour") VALUES ($1, $2, $3) ' +
                        'ON CONFLICT ("UserId", lower("Name")) DO UPDATE SET "Name" = "Tags"."Name" ' +
                        'RETURNING "Id"',
                    [userId, tagName, colour ?? TagColours[count % TagColours.length]]
                );
            }

            if (deck.tagCount >= MaxTagsPerDeck) {
                const [existing] = await this.db.queryTran(
                    client,
                    'SELECT 1 FROM "DeckTags" WHERE "DeckId" = $1 AND "TagId" = $2',
                    [deckId, tag.Id]
                );

                if (!existing) {
                    throw new DeckTagError(`A deck can have at most ${MaxTagsPerDeck} tags`);
                }
            }

            await this.db.queryTran(
                client,
                'INSERT INTO "DeckTags" ("DeckId", "TagId") VALUES ($1, $2) ON CONFLICT DO NOTHING',
                [deckId, tag.Id]
            );
        });

        return this.getTagsForDeck(deckId);
    }

    /**
     * Untags the deck, and deletes the tag once no deck has it
     * @returns {Promise<{id: number, name: string, colour: string}[]>} the deck's tags
     */
    async removeTagFromDeck(userId, deckId, tagId) {
        await this.db.transaction(async (client) => {
            await this.lockUserTags(client, userId);
            await this.db.queryTran(
                client,
                'DELETE FROM "DeckTags" dt USING "Tags" t ' +
                    'WHERE dt."TagId" = t."Id" AND dt."DeckId" = $1 AND dt."TagId" = $2 AND t."UserId" = $3',
                [deckId, tagId, userId]
            );
            await this.deleteUnusedUserTags(client, userId);
        });

        return this.getTagsForDeck(deckId);
    }

    async setTagColour(userId, tagId, colour) {
        if (!TagColours.includes(colour)) {
            throw new DeckTagError('That is not a tag colour');
        }

        const [tag] = await this.db.query(
            'UPDATE "Tags" t SET "Colour" = $3 WHERE t."Id" = $1 AND t."UserId" = $2 ' +
                `RETURNING ${TagColumns}`,
            [tagId, userId, colour]
        );

        return tag;
    }

    async deleteUnusedTags(userId) {
        await this.db.transaction(async (client) => {
            await this.lockUserTags(client, userId);
            await this.deleteUnusedUserTags(client, userId);
        });
    }

    // Serialises a user's tag changes, so the limits hold and a tag isn't deleted while being added
    async lockUserTags(client, userId) {
        await this.db.queryTran(client, `SELECT pg_advisory_xact_lock(hashtext('DeckTags'), $1)`, [
            userId
        ]);
    }

    async deleteUnusedUserTags(client, userId) {
        await this.db.queryTran(
            client,
            'DELETE FROM "Tags" t WHERE t."UserId" = $1 ' +
                'AND NOT EXISTS (SELECT 1 FROM "DeckTags" dt WHERE dt."TagId" = t."Id")',
            [userId]
        );
    }
}

module.exports = DeckTagService;
module.exports.DeckTagError = DeckTagError;
module.exports.TagColours = TagColours;
module.exports.MaxTagNameLength = MaxTagNameLength;
