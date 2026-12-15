const { db, resetDatabase } = require('../helpers/database');
const ConfigService = require('../../../../server/services/ConfigService');
const DeckService = require('../../../../server/services/DeckService');
const DeckTagService = require('../../../../server/services/DeckTagService');
const UserService = require('../../../../server/services/UserService');
const { DeckTagError } = require('../../../../server/services/DeckTagService');

describe('DeckTagService', function () {
    /** @type {DeckTagService} */
    let service;
    let player;
    let opponent;

    const addUser = async (username) =>
        (
            await new UserService(new ConfigService()).addUser({
                username,
                password: 'hash',
                email: `${username}@example.com`,
                registered: new Date(),
                registerIp: '127.0.0.1',
                verified: true
            })
        ).id;

    const addDeck = async (userId, name) => {
        const [deck] = await db.query(
            'INSERT INTO "Decks" ("UserId", "Uuid", "Identity", "Name", "Banned", "IncludeInSealed", "LastUpdated", "ExpansionId") ' +
                'VALUES ($1, $2, $2, $2, false, false, now(), (SELECT min("Id") FROM "Expansions")) RETURNING "Id"',
            [userId, name]
        );

        return deck.Id;
    };

    const tagNames = (tags) => tags.map((tag) => tag.name);

    beforeEach(async function () {
        await resetDatabase();
        service = new DeckTagService();
        player = await addUser('Player');
        opponent = await addUser('Opponent');
    });

    it('should create a tag with the next colour, and reuse it whatever its case', async function () {
        const first = await addDeck(player, 'First');
        const second = await addDeck(player, 'Second');

        await service.addTagToDeck(player, first, ' Tournament ');
        await service.addTagToDeck(player, first, 'Casual');
        const tags = await service.addTagToDeck(player, second, 'tournament');

        expect(tags).toEqual([{ id: expect.any(Number), name: 'Tournament', colour: 'red' }]);
        expect(await service.getTagsForUser(player)).toEqual([
            { id: expect.any(Number), name: 'Casual', colour: 'orange' },
            { id: tags[0].id, name: 'Tournament', colour: 'red' }
        ]);
    });

    it('should load the tags of several decks at once', async function () {
        const first = await addDeck(player, 'First');
        const second = await addDeck(player, 'Second');
        const untagged = await addDeck(player, 'Untagged');

        await service.addTagToDeck(player, first, 'Zoo');
        await service.addTagToDeck(player, first, 'Aggro');
        await service.addTagToDeck(player, second, 'Aggro', 'blue');

        const tagsByDeck = await service.getTagsForDecks([first, second, untagged]);

        expect(tagNames(tagsByDeck.get(first))).toEqual(['Aggro', 'Zoo']);
        expect(tagNames(tagsByDeck.get(second))).toEqual(['Aggro']);
        expect(tagsByDeck.get(untagged)).toEqual([]);
    });

    it('should refuse names that are blank or too long, and colours not in the palette', async function () {
        const deck = await addDeck(player, 'Deck');

        await expect(service.addTagToDeck(player, deck, '   ')).rejects.toThrow(DeckTagError);
        await expect(service.addTagToDeck(player, deck, 'x'.repeat(25))).rejects.toThrow(
            DeckTagError
        );
        await expect(service.addTagToDeck(player, deck, 'Aggro', 'url(x)')).rejects.toThrow(
            DeckTagError
        );
        await expect(
            db.query('INSERT INTO "Tags" ("UserId", "Name", "Colour") VALUES ($1, $2, $3)', [
                player,
                'Direct',
                '#ff0000'
            ])
        ).rejects.toThrow();
        expect(await service.getTagsForUser(player)).toEqual([]);
    });

    it('should allow at most 10 tags on a deck, but re-adding one it has is fine', async function () {
        const deck = await addDeck(player, 'Deck');

        for (let i = 0; i < 10; i++) {
            await service.addTagToDeck(player, deck, `Tag ${i}`);
        }

        await expect(service.addTagToDeck(player, deck, 'One more')).rejects.toThrow(DeckTagError);
        expect(await service.addTagToDeck(player, deck, 'tag 0')).toHaveLength(10);
    });

    it('should keep to the deck limit when tags are added at the same time', async function () {
        const deck = await addDeck(player, 'Deck');

        const results = await Promise.allSettled(
            Array.from({ length: 12 }, (_, i) => service.addTagToDeck(player, deck, `Tag ${i}`))
        );

        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(2);
        expect(await service.getTagsForDeck(deck)).toHaveLength(10);
    });

    it('should not fail when a tag is added to one deck as it is removed from its last', async function () {
        const first = await addDeck(player, 'First');
        const second = await addDeck(player, 'Second');
        const [tag] = await service.addTagToDeck(player, first, 'Shared');

        await Promise.all([
            service.removeTagFromDeck(player, first, tag.id),
            service.addTagToDeck(player, second, 'Shared')
        ]);

        expect(tagNames(await service.getTagsForDeck(second))).toEqual(['Shared']);
    });

    it("should not tag another player's deck", async function () {
        const deck = await addDeck(opponent, 'Theirs');

        await expect(service.addTagToDeck(player, deck, 'Mine')).rejects.toThrow(DeckTagError);
        expect(await service.getTagsForUser(player)).toEqual([]);
    });

    it('should delete a tag once no deck has it', async function () {
        const first = await addDeck(player, 'First');
        const second = await addDeck(player, 'Second');
        const [shared] = await service.addTagToDeck(player, first, 'Shared');
        await service.addTagToDeck(player, second, 'Shared');
        const [only] = await service.addTagToDeck(player, second, 'Alone');

        expect(tagNames(await service.removeTagFromDeck(player, first, shared.id))).toEqual([]);
        expect(tagNames(await service.removeTagFromDeck(player, second, only.id))).toEqual([
            'Shared'
        ]);
        expect(tagNames(await service.getTagsForUser(player))).toEqual(['Shared']);

        await db.query('DELETE FROM "Decks" WHERE "Id" = $1', [second]);
        await service.deleteUnusedTags(player);

        expect(await service.getTagsForUser(player)).toEqual([]);
    });

    it('should neither list nor count a tag that a failed tidy-up left without decks', async function () {
        await db.query(
            'INSERT INTO "Tags" ("UserId", "Name", "Colour") ' +
                "SELECT $1, 'Left ' || n, 'red' FROM generate_series(1, 100) n",
            [player]
        );

        expect(await service.getTagsForUser(player)).toEqual([]);
        expect(
            tagNames(await service.addTagToDeck(player, await addDeck(player, 'Deck'), 'New'))
        ).toEqual(['New']);
        expect(tagNames(await service.getTagsForUser(player))).toEqual(['New']);
    });

    it('should only change the colour of your own tags', async function () {
        const [tag] = await service.addTagToDeck(player, await addDeck(player, 'Deck'), 'Aggro');

        expect(await service.setTagColour(opponent, tag.id, 'green')).toBeUndefined();
        expect(await service.setTagColour(player, tag.id, 'green')).toEqual({
            ...tag,
            colour: 'green'
        });
        await expect(service.setTagColour(player, tag.id, 'gold')).rejects.toThrow(DeckTagError);
    });

    it('should filter the deck list to decks with any of the chosen tags', async function () {
        const deckService = new DeckService(new ConfigService());
        const aggro = await addDeck(player, 'Aggro deck');
        const control = await addDeck(player, 'Control deck');
        await addDeck(player, 'Untagged deck');
        const [aggroTag] = await service.addTagToDeck(player, aggro, 'Aggro');
        const [controlTag] = await service.addTagToDeck(player, control, 'Control');
        await service.addTagToDeck(player, control, 'Aggro');
        const count = (filter) =>
            deckService.getNumDecksForUser({ id: player }, { filter: JSON.stringify(filter) });

        expect(Number(await count([{ name: 'tags', value: [controlTag.id] }]))).toBe(1);
        expect(Number(await count([{ name: 'tags', value: [aggroTag.id, controlTag.id] }]))).toBe(
            2
        );
        expect(Number(await count([{ name: 'tags', value: [] }]))).toBe(3);
    });
});
