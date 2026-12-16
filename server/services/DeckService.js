const logger = require('../log');
const util = require('../util');
const db = require('../db');
const { expand, flatten } = require('../Array');
const Constants = require('../constants');
const { DeckExpansions } = require('../../master-vault-data/src/expansions');
const { cardIdFromMasterVault, isGiganticArtHalf } = require('../../master-vault-data/src/cardId');
const { PrintingIndex } = require('../../master-vault-data/src/printings');
const { withLocalImages } = require('./AccoladeImages');
const BonusOrder = Constants.Houses.concat(['amber', 'capture', 'damage', 'draw', 'discard']);

const allianceRestrictedRules = {
    befuddle: { expansions: [600] },
    ghostform: { expansions: [452, 600] },
    'heart-of-the-forest': { expansions: [435] },
    infurnace: { expansions: [452, 479, 874] },
    jervi: { expansions: [700] },
    'key-abduction': { expansions: [341, 435, 609, 700], maxQuantity: 1 },
    'legionary-trainer': { expansions: [600] },
    reiteration: { expansions: [886] },
    'strategic-feint': { expansions: [886] },
    'united-action': { expansions: [452, 496] },
    'winds-of-death': { expansions: [600, 609] }
};

const MaxPageSize = 50;

let printingIndex;
function getPrintingIndex() {
    if (!printingIndex) {
        printingIndex = PrintingIndex.fromPacks();
    }

    return printingIndex;
}

// The largest value a Postgres integer column holds
const MaxDeckId = 2147483647;

class DeckService {
    constructor(configService, cardService) {
        this.configService = configService;
        this.cardService = cardService;
        this.houseCache = {};
    }

    async getHouseIdFromName(house) {
        if (this.houseCache[house]) {
            return this.houseCache[house];
        }

        let houses;
        try {
            houses = await db.query('SELECT "Id", "Code" FROM "Houses"', []);
        } catch (err) {
            logger.error('Failed to retrieve houses', err);

            return undefined;
        }

        if (!houses || houses.length == 0) {
            logger.error('Could not find any houses');

            return undefined;
        }

        for (const house of houses) {
            this.houseCache[house.Code] = house.Id;
        }

        return this.houseCache[house];
    }

    async getByUuid(id) {
        let deck;

        try {
            deck = await db.query(
                'SELECT d.*, u."Username", e."ExpansionId" as "Expansion"' +
                    'FROM "Decks" d ' +
                    'JOIN "Users" u ON u."Id" = "UserId" ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId" ' +
                    'WHERE d."Uuid" = $1',
                [id]
            );
        } catch (err) {
            logger.error(`Failed to retrieve deck: ${id}`, err);

            throw new Error('Unable to fetch deck: ' + id);
        }

        if (!deck || deck.length === 0) {
            logger.warn(`Failed to retrieve deck: ${id} as it was not found`);

            return undefined;
        }

        const retDeck = this.mapDeck(deck[0]);

        await this.getDeckCardsAndHouses(retDeck);

        return retDeck;
    }

    async getByUuidForUser(id, userId) {
        let deck;

        try {
            deck = await db.query(
                'SELECT d.*, u."Username", e."ExpansionId" as "Expansion"' +
                    'FROM "Decks" d ' +
                    'JOIN "Users" u ON u."Id" = "UserId" ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId" ' +
                    'WHERE d."Uuid" = $1 AND d."UserId" = $2',
                [id, userId]
            );
        } catch (err) {
            logger.error(`Failed to retrieve deck: ${id} for user: ${userId}`, err);

            throw new Error('Unable to fetch deck: ' + id);
        }

        if (!deck || deck.length === 0) {
            return undefined;
        }

        const retDeck = this.mapDeck(deck[0]);

        await this.getDeckCardsAndHouses(retDeck);

        return retDeck;
    }

    async getById(id) {
        const deckId = Number(id);
        if (!Number.isInteger(deckId) || Math.abs(deckId) > MaxDeckId) {
            return undefined;
        }

        let deck;

        try {
            deck = await db.query(
                'SELECT d.*, u."Username", e."ExpansionId" as "Expansion", (SELECT COUNT(*) FROM "Decks" WHERE "Name" = d."Name") AS "DeckCount", ' +
                    '(SELECT COUNT(*) FROM "Games" g JOIN "GamePlayers" gp ON gp."GameId" = g."Id" WHERE g."WinnerId" = d."UserId" AND gp."DeckId" = d."Id") AS "WinCount", ' +
                    '(SELECT COUNT(*) FROM "Games" g JOIN "GamePlayers" gp ON gp."GameId" = g."Id" WHERE g."WinnerId" != d."UserId" AND g."WinnerId" IS NOT NULL AND gp."PlayerId" = d."UserId" AND gp."DeckId" = d."Id") AS "LoseCount", ' +
                    'ds."Games" AS "RecordGames", ds."Wins" AS "RecordWins", ds."DominantWins" AS "RecordDominantWins" ' +
                    'FROM "Decks" d ' +
                    'JOIN "Users" u ON u."Id" = "UserId" ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId" ' +
                    'LEFT JOIN "DeckStats" ds ON ds."Uuid" = d."Uuid" ' +
                    'WHERE d."Id" = $1 ',
                [deckId]
            );
        } catch (err) {
            logger.error(`Failed to retrieve deck: ${id}`, err);

            throw new Error('Unable to fetch deck: ' + id);
        }

        if (!deck || deck.length === 0) {
            logger.warn(`Failed to retrieve deck: ${id} as it was not found`);

            return undefined;
        }

        const retDeck = this.mapDeck(deck[0]);

        await this.getDeckCardsAndHouses(retDeck);

        return retDeck;
    }

    /**
     * The deck's record across every player who used it, from a "DeckStats" row (null columns = no games)
     * @param {string|number|null} games
     * @param {string|number|null} wins
     * @param {string|number|null} dominantWins
     * @returns {{dominantWins: number, games: number, losses: number, wins: number}}
     */
    mapDeckRecord(games, wins, dominantWins) {
        // Postgres returns counts as strings
        const gameCount = Number(games) || 0;
        const winCount = Number(wins) || 0;

        return {
            dominantWins: Number(dominantWins) || 0,
            games: gameCount,
            losses: gameCount - winCount,
            wins: winCount
        };
    }

    async refreshDeckStats() {
        try {
            await db.query('REFRESH MATERIALIZED VIEW CONCURRENTLY "DeckStats"');
        } catch (err) {
            logger.error('Failed to refresh deck stats', err);
        }
    }

    async deckExistsForUser(user, deckId) {
        let deck;
        try {
            deck = await db.query(
                'SELECT 1 FROM "Decks" d WHERE d."Identity" = $1 AND d."UserId" = $2',
                [deckId, user.id]
            );
        } catch (err) {
            logger.error(`Failed to check deck: ${deckId}`, err);

            return false;
        }

        return deck && deck.length > 0;
    }

    async getStandaloneDeckById(standaloneId) {
        let deck;

        try {
            deck = await db.query(
                'SELECT d.*, e."ExpansionId" as "Expansion" ' +
                    'FROM "StandaloneDecks" d ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId" ' +
                    'WHERE d."Id" = $1 ',
                [standaloneId]
            );
        } catch (err) {
            logger.error(`Failed to retrieve deck: ${standaloneId}`, err);

            throw new Error('Unable to fetch deck: ' + standaloneId);
        }

        if (!deck || deck.length === 0) {
            logger.warn(`Failed to retrieve deck: ${standaloneId} as it was not found`);

            return undefined;
        }

        const retDeck = this.mapDeck(deck[0]);

        await this.getDeckCardsAndHouses(retDeck, true);

        return retDeck;
    }

    async getStandaloneDecks() {
        let decks;

        try {
            decks = await db.query(
                'SELECT d.*, e."ExpansionId" as "Expansion" ' +
                    'FROM "StandaloneDecks" d ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId"'
            );
        } catch (err) {
            logger.error('Failed to retrieve standalone decks', err);

            throw new Error('Unable to fetch standalone decks');
        }

        if (!decks || decks.length === 0) {
            logger.warn('Failed to retrieve standalone decks, none found');

            return undefined;
        }

        const retDecks = [];
        for (const deck of decks) {
            const retDeck = this.mapDeck(deck);

            retDeck.verified = true;

            await this.getDeckCardsAndHouses(retDeck, true);

            retDecks.push(retDeck);
        }

        return retDecks;
    }

    async createStandalone(deck) {
        return this.insertDeck(deck);
    }

    async getSealedDeck(expansions) {
        const dbExpansions = DeckExpansions.filter(
            (expansion) => expansion.sealedKey && expansions && expansions[expansion.sealedKey]
        ).map((expansion) => expansion.id);

        if (dbExpansions.length === 0) {
            logger.warn('No sealed expansions selected');
            return undefined;
        }

        let deck;
        const expansionStr = dbExpansions.join(',');
        try {
            deck = await db.query(
                `SELECT d.*, e."ExpansionId" AS "Expansion" from "Decks" d JOIN "Expansions" e on e."Id" = d."ExpansionId" WHERE d."ExpansionId" IN (SELECT "Id" FROM "Expansions" WHERE "ExpansionId" IN(${expansionStr})) AND "IncludeInSealed" = True ORDER BY random() LIMIT 1`
            );
        } catch (err) {
            logger.error('Failed to fetch random deck', err);
            throw new Error('Failed to fetch random deck');
        }

        if (!deck || deck.length === 0) {
            logger.warn('Could not find any sealed decks!');
            return undefined;
        }

        const retDeck = this.mapDeck(deck[0]);

        await this.getDeckCardsAndHouses(retDeck);

        return retDeck;
    }

    async getNumDecksForUser(
        user,
        options = { page: 1, pageSize: 10, sort: 'lastUpdated', sortDir: 'desc', filter: [] }
    ) {
        let ret;
        const params = [user.id];
        const index = 2;
        const filter = this.processFilter(index, params, options?.filter);

        try {
            ret = await db.query(
                'SELECT COUNT(*) AS "NumDecks" FROM "Decks" d JOIN "Expansions" e ON e."Id" = d."ExpansionId" WHERE "UserId" = $1 ' +
                    filter,
                params
            );
        } catch (err) {
            logger.error('Failed to count users decks');

            throw new Error('Failed to count decks');
        }

        return ret && ret.length > 0 ? ret[0].NumDecks : 0;
    }

    mapColumn(column, isSort = false) {
        switch (column) {
            case 'lastUpdated':
                return '"LastUpdated"';
            case 'name':
                return isSort ? 'lower("Name")' : 'lower(d."Name")';
            case 'expansion':
                return isSort ? '"Expansion"' : 'e."ExpansionId"';
            case 'winRate':
                return '"WinRate"';
            case 'isAlliance':
                return '"IsAlliance"';
            case 'isFavourite':
                return '"IsFavourite"';
            default:
                return '"LastUpdated"';
        }
    }

    processFilter(index, params, filterOptions) {
        if (typeof filterOptions === 'string') {
            try {
                filterOptions = JSON.parse(filterOptions);
            } catch (error) {
                filterOptions = [];
            }
        }
        let filter = '';

        for (const filterObject of filterOptions || []) {
            if (filterObject.name === 'expansion') {
                if (!filterObject.value) {
                    continue;
                }
                if (filterObject.value.length === 0) {
                    filter += 'AND 1 = 0 ';
                    continue;
                }
                filter += `AND ${this.mapColumn(filterObject.name)} IN ${expand(
                    1,
                    filterObject.value.length,
                    index
                )} `;
                params.push(
                    ...filterObject.value.map((v) =>
                        typeof v === 'object' && v !== null ? v.value : v
                    )
                );
                index += filterObject.value.length;
            } else if (filterObject.name === 'tags') {
                const tagIds = Array.isArray(filterObject.value)
                    ? filterObject.value.map((v) => parseInt(v, 10)).filter((v) => !isNaN(v))
                    : [];
                if (tagIds.length === 0) {
                    continue;
                }
                filter += `AND d."Id" IN (SELECT "DeckId" FROM "DeckTags" WHERE "TagId" = ANY($${index++})) `;
                params.push(tagIds);
            } else if (filterObject.name === 'isAlliance') {
                filter += `AND ${this.mapColumn(filterObject.name)} = $${index++} `;
                params.push(filterObject.value);
            } else {
                const value = String(filterObject.value ?? '').replace(/[\\%_]/g, '\\$&');
                filter += `AND ${this.mapColumn(filterObject.name)} LIKE $${index++} ESCAPE '\\' `;
                params.push(`%${filterObject.name === 'name' ? value.toLowerCase() : value}%`);
            }
        }

        return filter;
    }

    async findForUser(
        user,
        options = { page: 1, pageSize: 10, sort: 'lastUpdated', sortDir: 'desc', filter: [] }
    ) {
        const retDecks = [];
        let decks;
        const pageSize = Math.min(Math.max(parseInt(options.pageSize, 10) || 10, 1), MaxPageSize);
        const page = Math.max(parseInt(options.page, 10) || 1, 1);
        const sortColumn = this.mapColumn(options.sort, true);
        const sortDir = options.sortDir === 'desc' ? 'DESC' : 'ASC';
        const params = [user.id, pageSize, (page - 1) * pageSize];

        const index = 4;
        const filter = this.processFilter(index, params, options.filter);

        try {
            decks = await db.query(
                'SELECT *, CASE WHEN "WinCount" + "LoseCount" = 0 THEN 0 ELSE (CAST("WinCount" AS FLOAT) / ("WinCount" + "LoseCount")) * 100 END AS "WinRate" FROM ( ' +
                    'SELECT d.*, u."Username", e."ExpansionId" as "Expansion", (SELECT COUNT(*) FROM "Decks" WHERE "Name" = d."Name") AS "DeckCount", ' +
                    '(SELECT COUNT(*) FROM "Games" g JOIN "GamePlayers" gp ON gp."GameId" = g."Id" WHERE g."WinnerId" = $1 AND gp."DeckId" = d."Id") AS "WinCount", ' +
                    '(SELECT COUNT(*) FROM "Games" g JOIN "GamePlayers" gp ON gp."GameId" = g."Id" WHERE g."WinnerId" != $1 AND g."WinnerId" IS NOT NULL AND gp."PlayerId" = $1 AND gp."DeckId" = d."Id") AS "LoseCount", ' +
                    'ds."Games" AS "RecordGames", ds."Wins" AS "RecordWins", ds."DominantWins" AS "RecordDominantWins" ' +
                    'FROM "Decks" d ' +
                    'JOIN "Users" u ON u."Id" = "UserId" ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId" ' +
                    'LEFT JOIN "DeckStats" ds ON ds."Uuid" = d."Uuid" ' +
                    'WHERE "UserId" = $1 ' +
                    filter +
                    ') sq ' +
                    `ORDER BY ${sortColumn} ${sortDir}, "LastUpdated" DESC, "Id" DESC ` +
                    'LIMIT $2 ' +
                    'OFFSET $3',
                params
            );
        } catch (err) {
            logger.error('Failed to retrieve decks', err);

            throw new Error('Failed to retrieve decks');
        }

        for (const deck of decks) {
            const retDeck = this.mapDeck(deck);

            await this.getDeckCardsAndHouses(retDeck);

            retDecks.push(retDeck);
        }

        return retDecks;
    }

    async getDeckCardsAndHouses(deck, standalone = false) {
        let cardTableQuery;

        if (standalone) {
            cardTableQuery = 'SELECT * FROM "StandaloneDeckCards" WHERE "DeckId" = $1';
        } else {
            cardTableQuery =
                'SELECT dc.*, h."Code" as "House" FROM "DeckCards" dc LEFT JOIN "Houses" h ON h."Id" = dc."HouseId" WHERE "DeckId" = $1';
        }

        const cards = await db.query(cardTableQuery, [deck.id]);

        const houseTable = standalone ? 'StandaloneDeckHouses' : 'DeckHouses';
        const houses = await db.query(
            `SELECT * FROM "${houseTable}" dh JOIN "Houses" h ON h."Id" = dh."HouseId" WHERE "DeckId" = $1`,
            [deck.id]
        );
        deck.houses = houses.map((house) => house.Code);

        const printings = getPrintingIndex();
        deck.cards = cards.map((card) => {
            // Decks imported before houses were stored for every card get theirs worked out from
            // the deck. If that isn't possible the card's own house is used.
            const house =
                card.House ||
                card.Maverick ||
                card.Anomaly ||
                printings.inferHouse(card.CardId, deck, { nonDeck: !!card.IsNonDeck });
            let image = card.ImageUrl || undefined;
            if (!image && house) {
                const imageName = printings.getImageName(card.CardId, house, {
                    maverick: !!card.Maverick,
                    anomaly: !!card.Anomaly
                });
                image = imageName !== card.CardId ? imageName : undefined;
            }

            return {
                dbId: card.Id,
                id: card.CardId,
                count: card.Count,
                maverick: card.Maverick || undefined,
                anomaly: card.Anomaly || undefined,
                image: image,
                house: house,
                isNonDeck: card.IsNonDeck,
                prophecyId: card.ProphecyId || undefined,
                enhancements: card.Enhancements
                    ? card.Enhancements.replace(/[[{}"\]]/gi, '')
                          .split(',')
                          .filter((c) => c.length > 0)
                          .sort((a, b) => BonusOrder.indexOf(a) - BonusOrder.indexOf(b))
                    : undefined
            };
        });

        // Sort cards: prophecy cards by ProphecyId first, then by dbId, others maintain original order
        deck.cards.sort((a, b) => {
            // Put deck cards first.
            if (!a.isNonDeck && b.isNonDeck) {
                return -1;
            }
            if (a.isNonDeck && !b.isNonDeck) {
                return 1;
            }

            // If both have ProphecyId, sort by ProphecyId first, then by dbId
            if (a.prophecyId && b.prophecyId) {
                if (a.prophecyId !== b.prophecyId) {
                    return a.prophecyId - b.prophecyId;
                }
                return a.dbId - b.dbId;
            }
            // If neither has ProphecyId, maintain original order by dbId
            return a.dbId - b.dbId;
        });

        if (!standalone) {
            const accolades = await db.query(
                'SELECT * FROM "DeckAccolades" WHERE "DeckId" = $1 ORDER BY "Id"',
                [deck.id]
            );
            deck.accolades = await withLocalImages(
                accolades.map((a) => ({
                    id: a.AccoladeId,
                    name: a.Name,
                    image: a.ImageUrl,
                    shown: a.Shown
                }))
            );
        }

        deck.isStandalone = standalone;
    }

    /**
     * Fetches a deck from Master Vault and keeps a copy of the response.
     * @param {string} uuid
     */
    async fetchDeckResponse(uuid) {
        let deckResponse;

        try {
            const response = await util.httpRequest(
                `https://www.keyforgegame.com/api/decks/${uuid}/?links=cards`,
                { allowedHosts: ['www.keyforgegame.com'] }
            );

            if (response[0] === '<') {
                logger.error('Invalid response fetching deck: %s %s', uuid, response);

                throw new Error('Invalid response from Api. Please try again later.');
            }

            deckResponse = JSON.parse(response);
        } catch (error) {
            logger.error(`Unable to fetch deck ${uuid}`, error);

            throw new Error('Invalid response from Api. Please try again later.');
        }

        if (!deckResponse || !deckResponse._linked || !deckResponse.data) {
            throw new Error('Invalid response from Api. Please try again later.');
        }

        await this.saveMasterVaultResponse(deckResponse);

        return deckResponse;
    }

    async create(user, deck) {
        const deckResponse = await this.fetchDeckResponse(deck.uuid);

        const validExpansion = await this.checkValidDeckExpansion({
            expansion: deckResponse.data.expansion,
            uuid: deckResponse.data.id
        });
        if (!validExpansion) {
            return {
                success: false,
                message: 'This deck is from a future expansion and not currently supported'
            };
        }

        let newDeck;
        try {
            newDeck = await this.parseDeckResponse(deck.username, deckResponse);
        } catch (error) {
            if (!error.unknownCards) {
                throw error;
            }

            return { success: false, message: error.message };
        }

        if (!newDeck) {
            throw new Error('There was a problem importing your deck, please try again later.');
        }

        const deckExists = await this.deckExistsForUser(user, newDeck.identity);
        if (deckExists) {
            return {
                success: false,
                message: 'Deck already exists.'
            };
        }

        newDeck.isAlliance = false;

        const response = await this.insertDeck(newDeck, user);

        return {
            success: true,
            deck: await this.getById(response.id)
        };
    }

    async createAlliance(user, deck) {
        if (!Array.isArray(deck.pods) || deck.pods.length !== 3) {
            throw new Error('Alliance decks must be built from exactly 3 house pods');
        }

        const parsedPods = deck.pods.map((pod) => {
            const [deckId, house] = typeof pod === 'string' ? pod.split(':') : [];
            return {
                deckId,
                house
            };
        });

        if (parsedPods.some((pod) => !pod.deckId || !pod.house)) {
            throw new Error('Each pod must be in the format deckUuid:house');
        }

        const uniqueHouses = new Set(parsedPods.map((pod) => pod.house));
        if (uniqueHouses.size !== 3) {
            throw new Error('Alliance decks must use 3 different houses');
        }

        const deckIds = parsedPods.map((pod) => pod.deckId);
        const uniqueDeckIds = Array.from(new Set(deckIds));
        const ownedDeckPromises = uniqueDeckIds.map((deckId) =>
            this.getByUuidForUser(deckId, user.id)
        );
        const decksByUuid = {};
        let cardsById;
        const allCardsById = await this.cardService.getAllCards();
        let expansionId;

        const ownedDecks = await Promise.all(ownedDeckPromises);
        const missingOwnedDeckIds = [];

        for (let i = 0; i < ownedDecks.length; i++) {
            const dbDeck = ownedDecks[i];
            if (!dbDeck) {
                missingOwnedDeckIds.push(uniqueDeckIds[i]);
                continue;
            }

            if (!expansionId) {
                expansionId = dbDeck.expansion;
            } else if (expansionId !== dbDeck.expansion) {
                throw new Error(
                    'Failed to create deck. Only Alliance from the same expansion is allowed'
                );
            }

            if (!cardsById) {
                cardsById = await this.cardService.getCardsForExpansionById(
                    undefined,
                    dbDeck.expansion
                );
                deck.expansion = dbDeck.expansion;
            }

            decksByUuid[dbDeck.uuid] = dbDeck;
        }

        if (missingOwnedDeckIds.length > 0) {
            const missingDeckChecks = await Promise.all(
                missingOwnedDeckIds.map((deckId) => this.getByUuid(deckId))
            );

            if (missingDeckChecks.some((dbDeck) => !!dbDeck)) {
                throw new Error('Failed to create deck. You may only use your own decks');
            }

            throw new Error('Failed to create deck. One or more source decks do not exist');
        }

        const expansion = Constants.Expansions.find((candidate) => candidate.id === expansionId);
        const expansionRequiresTide = Boolean(expansion?.tideRequired);
        const expansionRequiresToken = Boolean(expansion?.tokenRequired);
        const expansionSupportsProphecy = Boolean(expansion?.prophecySupported);
        const selectedDeckIds = uniqueDeckIds;

        for (const pod of parsedPods) {
            const sourceDeck = decksByUuid[pod.deckId];
            if (!sourceDeck.houses.includes(pod.house)) {
                throw new Error('Failed to create deck. Invalid house selection for source deck');
            }
        }

        const selectedTokenId = deck.tokenCard && deck.tokenCard.id ? deck.tokenCard.id : undefined;
        const selectedTokenSourceDeck = deck.tokenSourceDeck;

        if (expansionRequiresToken && !selectedTokenId && !selectedTokenSourceDeck) {
            throw new Error('Token creature source must be specified for this set');
        }

        if (!expansionRequiresToken && (selectedTokenId || selectedTokenSourceDeck)) {
            throw new Error('Token creature reference cards are not allowed for this set');
        }

        const isTokenCreatureCard = (card) => {
            const cardType =
                card?.card?.type || cardsById?.[card?.id]?.type || allCardsById?.[card?.id]?.type;
            return card?.isNonDeck && card?.id !== 'the-tide' && cardType === 'token creature';
        };

        let tokenCardToAdd;
        if (expansionRequiresToken) {
            if (selectedTokenSourceDeck) {
                const sourceDeck = decksByUuid[selectedTokenSourceDeck];
                if (!sourceDeck || !selectedDeckIds.includes(selectedTokenSourceDeck)) {
                    throw new Error(
                        'Selected token source deck must contribute at least one selected pod'
                    );
                }

                tokenCardToAdd = sourceDeck.cards.find((card) => isTokenCreatureCard(card));
            } else {
                for (const selectedDeckId of selectedDeckIds) {
                    const selectedDeck = decksByUuid[selectedDeckId];
                    const tokenCard = selectedDeck.cards.find(
                        (card) => card.id === selectedTokenId && isTokenCreatureCard(card)
                    );

                    if (tokenCard) {
                        tokenCardToAdd = tokenCard;
                        break;
                    }
                }
            }

            if (!tokenCardToAdd) {
                throw new Error('Selected token creature must come from a contributing deck');
            }
        }

        const prophecySourceDecks = selectedDeckIds
            .map((selectedDeckId) => decksByUuid[selectedDeckId])
            .filter((selectedDeck) =>
                selectedDeck.cards.some(
                    (card) => (card.card && card.card.type === 'prophecy') || card.prophecyId
                )
            );

        if (!expansionSupportsProphecy && deck.prophecySourceDeck) {
            throw new Error('Prophecy cards are not allowed for this set');
        }

        let prophecySourceDeck;
        if (expansionSupportsProphecy && prophecySourceDecks.length > 0) {
            if (prophecySourceDecks.length === 1) {
                prophecySourceDeck = prophecySourceDecks[0];
                if (
                    deck.prophecySourceDeck &&
                    deck.prophecySourceDeck !== prophecySourceDeck.uuid
                ) {
                    throw new Error('Invalid prophecy source deck specified');
                }
            } else {
                if (!deck.prophecySourceDeck) {
                    throw new Error('Prophecy source deck must be specified for this alliance');
                }

                prophecySourceDeck = decksByUuid[deck.prophecySourceDeck];
                if (!prophecySourceDeck) {
                    throw new Error('Invalid prophecy source deck specified');
                }

                if (!selectedDeckIds.includes(prophecySourceDeck.uuid)) {
                    throw new Error(
                        'Prophecy source deck must contribute at least one selected pod'
                    );
                }

                const sourceHasProphecy = prophecySourceDeck.cards.some(
                    (card) => (card.card && card.card.type === 'prophecy') || card.prophecyId
                );
                if (!sourceHasProphecy) {
                    throw new Error(
                        'Selected prophecy source deck does not contain prophecy cards'
                    );
                }
            }
        }

        if (!expansionSupportsProphecy && prophecySourceDecks.length > 0) {
            throw new Error('Prophecy cards are not allowed for this set');
        }

        deck.houses = Constants.Houses.filter((house) =>
            parsedPods.some((pod) => pod.house === house)
        );

        const podCards = [];

        if (prophecySourceDeck) {
            const sourceProphecyCards = prophecySourceDeck.cards.filter(
                (card) => (card.card && card.card.type === 'prophecy') || card.prophecyId
            );

            for (const card of sourceProphecyCards) {
                podCards.push({
                    ...card,
                    prophecyId: card.prophecyId
                });
            }
        }

        if (expansionRequiresToken && tokenCardToAdd) {
            podCards.push(tokenCardToAdd);
        }

        for (const pod of parsedPods) {
            const dbDeck = decksByUuid[pod.deckId];
            const house = pod.house;

            for (const card of dbDeck.cards) {
                if ((card.card && card.card.type === 'prophecy') || card.prophecyId) {
                    continue;
                }

                if (card.card && card.card.type === 'archon power') {
                    continue;
                }

                if (card.isNonDeck) {
                    continue;
                }

                if (card.maverick === house || card.anomaly === house || card.house === house) {
                    podCards.push(card);
                } else if (!card.maverick && !card.anomaly && !card.house) {
                    if (cardsById[card.id] && cardsById[card.id].house === house) {
                        podCards.push(card);
                    } else if (allCardsById[card.id].house === house) {
                        podCards.push(card);
                    }
                }
            }
        }

        if (expansionRequiresTide) {
            podCards.push({
                count: 1,
                id: 'the-tide',
                isNonDeck: true
            });
        }

        const isSingleUnmodifiedArchonDeck = this.isSingleUnmodifiedArchonDeck(
            parsedPods,
            decksByUuid
        );
        if (!isSingleUnmodifiedArchonDeck) {
            this.validateAllianceRestrictedList(podCards, expansionId);
        }

        deck.lastUpdated = new Date();
        deck.identity = deck.name;
        deck.cards = podCards;
        deck.isAlliance = true;

        return this.insertDeck(deck, user);
    }

    isSingleUnmodifiedArchonDeck(parsedPods, decksByUuid) {
        const uniqueDeckIds = Array.from(new Set(parsedPods.map((pod) => pod.deckId)));
        if (uniqueDeckIds.length !== 1) {
            return false;
        }

        const sourceDeck = decksByUuid[uniqueDeckIds[0]];
        if (!sourceDeck || !Array.isArray(sourceDeck.houses) || sourceDeck.houses.length !== 3) {
            return false;
        }

        const selectedHouses = parsedPods.map((pod) => pod.house).sort();
        const sourceHouses = [...sourceDeck.houses].sort();

        return selectedHouses.join(':') === sourceHouses.join(':');
    }

    validateAllianceRestrictedList(cards, expansionId) {
        const applicableRules = Object.entries(allianceRestrictedRules)
            .filter(([, rule]) => rule.expansions.includes(expansionId))
            .reduce((acc, [cardId, rule]) => {
                acc[cardId] = rule;
                return acc;
            }, {});

        if (Object.keys(applicableRules).length === 0) {
            return;
        }

        const restrictedCardsInDeck = cards.filter(
            (card) => !card.isNonDeck && applicableRules[card.id]
        );

        const quantitiesByCardId = restrictedCardsInDeck.reduce((acc, card) => {
            acc[card.id] = (acc[card.id] || 0) + (card.count || 1);
            return acc;
        }, {});

        const restrictedCardIds = Object.keys(quantitiesByCardId);
        if (restrictedCardIds.length > 1) {
            throw new Error('Alliance deck may include cards from only one restricted card name');
        }

        const restrictedCardId = restrictedCardIds[0];
        if (!restrictedCardId) {
            return;
        }

        const rule = applicableRules[restrictedCardId];
        if (rule.maxQuantity && quantitiesByCardId[restrictedCardId] > rule.maxQuantity) {
            throw new Error(
                `Alliance restricted card ${restrictedCardId} exceeds quantity limit of ${rule.maxQuantity}`
            );
        }
    }

    async checkValidDeckExpansion(deck) {
        let ret;
        try {
            ret = await db.query('SELECT 1 FROM "Expansions" WHERE "ExpansionId" = $1', [
                deck.expansion
            ]);
        } catch (err) {
            logger.error('Failed to check expansion', err, deck.expansion, deck.uuid);

            return false;
        }

        return ret && ret.length > 0;
    }

    async insertDeck(deck, user) {
        const deckCardParams = [];
        for (const card of deck.cards) {
            deckCardParams.push(card.id, card.count, card.maverick, card.anomaly);
            if (user) {
                deckCardParams.push(
                    card.image,
                    await this.getHouseIdFromName(card.house),
                    card.enhancements ? JSON.stringify(card.enhancements) : undefined,
                    card.isNonDeck,
                    card.prophecyId
                );
            }

            deckCardParams.push(undefined); // Placeholder for the deck id, filled in below
            if (!user) {
                deckCardParams.push(card.enhancements);
            }
        }

        const columnsPerCard = user ? 10 : 6;
        const deckIdOffset = user ? 9 : 4;

        try {
            await db.transaction(async (client) => {
                let ret;
                if (user) {
                    ret = await db.queryTran(
                        client,
                        'INSERT INTO "Decks" ("UserId", "Uuid", "Identity", "Name", "IncludeInSealed", "LastUpdated", "Verified", "ExpansionId", "Flagged", "Banned", "IsAlliance") ' +
                            'VALUES ($1, $2, $3, $4, $5, $6, false, (SELECT "Id" FROM "Expansions" WHERE "ExpansionId" = $7), false, false, $8) RETURNING "Id"',
                        [
                            user.id,
                            deck.uuid,
                            deck.identity,
                            deck.name,
                            !deck.isAlliance,
                            deck.lastUpdated,
                            deck.expansion,
                            deck.isAlliance
                        ]
                    );
                } else {
                    ret = await db.queryTran(
                        client,
                        'INSERT INTO "StandaloneDecks" ("Identity", "Name", "LastUpdated", "ExpansionId") ' +
                            'VALUES ($1, $2, $3, (SELECT "Id" FROM "Expansions" WHERE "ExpansionId" = $4)) RETURNING "Id"',
                        [deck.identity, deck.name, deck.lastUpdated || new Date(), deck.expansion]
                    );
                }

                deck.id = ret[0].Id;

                for (let i = deckIdOffset; i < deckCardParams.length; i += columnsPerCard) {
                    deckCardParams[i] = deck.id;
                }

                if (user) {
                    await db.queryTran(
                        client,
                        `INSERT INTO "DeckCards" ("CardId", "Count", "Maverick", "Anomaly", "ImageUrl", "HouseId", "Enhancements", "IsNonDeck", "ProphecyId", "DeckId") VALUES ${expand(
                            deck.cards.length,
                            columnsPerCard
                        )}`,
                        deckCardParams
                    );
                } else {
                    await db.queryTran(
                        client,
                        `INSERT INTO "StandaloneDeckCards" ("CardId", "Count", "Maverick", "Anomaly", "DeckId", "Enhancements") VALUES ${expand(
                            deck.cards.length,
                            columnsPerCard
                        )}`,
                        deckCardParams
                    );
                }

                const deckHouseTable = user ? '"DeckHouses"' : '"StandaloneDeckHouses"';
                await db.queryTran(
                    client,
                    `INSERT INTO ${deckHouseTable} ("DeckId", "HouseId") VALUES ($1, (SELECT "Id" FROM "Houses" WHERE "Code" = $2)), ` +
                        '($1, (SELECT "Id" FROM "Houses" WHERE "Code" = $3)), ($1, (SELECT "Id" FROM "Houses" WHERE "Code" = $4))',
                    flatten([deck.id, deck.houses])
                );

                if (user && deck.accolades && deck.accolades.length > 0) {
                    const accoladeParams = [];
                    for (let i = 0; i < deck.accolades.length; i++) {
                        const accolade = deck.accolades[i];
                        accoladeParams.push(
                            deck.id,
                            accolade.id,
                            accolade.name,
                            accolade.image,
                            i < 3
                        );
                    }

                    await db.queryTran(
                        client,
                        `INSERT INTO "DeckAccolades" ("DeckId", "AccoladeId", "Name", "ImageUrl", "Shown") VALUES ${expand(
                            deck.accolades.length,
                            5
                        )}`,
                        accoladeParams
                    );
                }
            });
        } catch (err) {
            logger.error('Failed to add deck', err);

            throw new Error('Failed to import deck');
        }

        return deck;
    }

    async update(deck) {
        if (deck.verified) {
            try {
                await db.query(
                    'UPDATE "Decks" SET "Verified" = true, "LastUpdated" = $2 WHERE "Id" = $1',
                    [deck.id, new Date()]
                );
            } catch (err) {
                logger.error('Failed to update deck', err);

                throw new Error('Failed to update deck');
            }
        }

        for (const card of deck.cards) {
            if (card.enhancements) {
                try {
                    await db.query('UPDATE "DeckCards" SET "Enhancements" = $2 WHERE "Id" = $1', [
                        card.dbId,
                        card.enhancements
                    ]);
                } catch (err) {
                    logger.error('Failed to update deck enhancements', err);

                    throw new Error('Failed to update deck');
                }
            }
        }
    }

    async delete(id) {
        try {
            await db.query('DELETE FROM "Decks" WHERE "Id" = $1', [id]);
        } catch (err) {
            logger.error('Failed to delete deck', err);

            throw new Error('Failed to delete deck');
        }
    }

    async deleteMany(ids) {
        if (!ids || ids.length === 0) {
            return;
        }

        try {
            await db.query(`DELETE FROM "Decks" WHERE "Id" IN ${expand(1, ids.length)}`, ids);
        } catch (err) {
            logger.error('Failed to delete decks', err);

            throw new Error('Failed to delete decks');
        }
    }

    async checkDeckOwnershipForUser(userId, ids) {
        if (!ids || ids.length === 0) {
            return { allExist: false, allOwned: false };
        }

        try {
            const result = await db.query(
                `SELECT COUNT(*) AS "TotalCount",
                        COUNT(*) FILTER (WHERE "UserId" = $1) AS "OwnedCount"
                 FROM "Decks"
                 WHERE "Id" = ANY($2)`,
                [userId, ids]
            );
            const totalCount = parseInt(result[0].TotalCount, 10);
            const ownedCount = parseInt(result[0].OwnedCount, 10);

            return {
                allExist: totalCount === ids.length,
                allOwned: ownedCount === ids.length
            };
        } catch (err) {
            logger.error('Failed to verify deck ownership', err);

            throw new Error('Failed to verify deck ownership');
        }
    }

    async getFlaggedUnverifiedDecksForUser(user) {
        const retDecks = [];
        let decks;

        try {
            decks = await db.query(
                'SELECT d.*, u."Username", e."ExpansionId" as "Expansion", (SELECT COUNT(*) FROM "Decks" WHERE "Name" = d."Name") AS "DeckCount", ' +
                    '(SELECT COUNT(*) FROM "Games" g JOIN "GamePlayers" gp ON gp."GameId" = g."Id" WHERE g."WinnerId" = $1 AND gp."DeckId" = d."Id") AS "WinCount", ' +
                    '(SELECT COUNT(*) FROM "Games" g JOIN "GamePlayers" gp ON gp."GameId" = g."Id" WHERE g."WinnerId" != $1 AND g."WinnerId" IS NOT NULL AND gp."PlayerId" = $1 AND gp."DeckId" = d."Id") AS "LoseCount" ' +
                    'FROM "Decks" d ' +
                    'JOIN "Users" u ON u."Id" = "UserId" ' +
                    'JOIN "Expansions" e on e."Id" = d."ExpansionId" ' +
                    'WHERE u."Id" = $1 AND d."Verified" = False AND (SELECT COUNT(*) FROM "Decks" WHERE "Name" = d."Name") > $2',
                [user.id, this.configService.getValueForSection('lobby', 'lowerDeckThreshold')]
            );
        } catch (err) {
            logger.error(`Failed to retrieve unverified decks: ${user.id}`, err);

            throw new Error(`Unable to fetch unverified decks: ${user.id}`);
        }

        for (const deck of decks) {
            const retDeck = this.mapDeck(deck);

            await this.getDeckCardsAndHouses(deck);

            retDecks.push(retDeck);
        }

        return retDecks;
    }

    async toggleFavourite(deckId) {
        let result;

        try {
            result = await db.query(
                'UPDATE "Decks" SET "IsFavourite" = NOT "IsFavourite" WHERE "Id" = $1 RETURNING "IsFavourite"',
                [deckId]
            );
        } catch (err) {
            logger.error(`Failed to toggle favourite: ${deckId}`, err);

            throw new Error('Failed to update deck');
        }

        return !!result?.[0]?.IsFavourite;
    }

    async verifyDecksForUser(user) {
        try {
            await db.query(
                'UPDATE "Decks" SET "Verified" = True WHERE "UserId" = $1 AND "Verified" = False',
                [user.id]
            );
        } catch (err) {
            logger.error(`Failed to verify decks: ${user.id}`, err);

            throw new Error(`Unable to unverify decks: ${user.id}`);
        }
    }

    async parseDeckResponse(username, deckResponse) {
        const allCards = await this.cardService.getAllCards();

        const deckCards = deckResponse._linked.cards;

        const enhancementsByCardId = {};

        if (deckResponse.data.bonus_icons) {
            for (const icon of deckResponse.data.bonus_icons) {
                if (!enhancementsByCardId[icon.card_id]) {
                    enhancementsByCardId[icon.card_id] = [];
                }

                enhancementsByCardId[icon.card_id].push(icon.bonus_icons);
            }
        }

        const printings = getPrintingIndex();
        const unknownCards = [];

        let cards = deckCards.map((card) => {
            // Cards are identified by where they were printed. Reprint sets don't have pack
            // data, so their cards fall back to being identified by title.
            const id =
                printings.resolveCardId(card) ||
                cardIdFromMasterVault(card) + (isGiganticArtHalf(card) ? '2' : '');
            const house = card.house.toLowerCase().replace(' ', '');
            const count = deckResponse.data._links.cards.filter((uuid) => uuid === card.id).length;

            if (!allCards[id]) {
                unknownCards.push({
                    id: id,
                    title: card.card_title_en || card.card_title,
                    expansion: card.expansion,
                    number: card.card_number,
                    house: house,
                    type: card.card_type,
                    masterVaultId: card.id
                });
            }

            const retCard = {
                id: id,
                count: count,
                house: house,
                isNonDeck: card.is_non_deck
            };

            if (card.is_maverick) {
                retCard.maverick = house;
            } else if (card.is_anomaly) {
                retCard.anomaly = house;
            }

            const image = printings.getImageName(id, house, {
                maverick: card.is_maverick,
                anomaly: card.is_anomaly
            });
            if (image !== id) {
                retCard.image = image;
            }

            // Store sort_override for prophecy cards
            if (card.sort_override !== undefined && card.sort_override !== null) {
                retCard.sortOverride = card.sort_override;
            }

            if (card.is_enhanced) {
                retCard.enhancements = [];
                retCard.uuid = card.id;
            }

            return retCard;
        });

        if (unknownCards.length > 0) {
            const names = unknownCards.map((card) => `${card.title} (${card.id})`).join(', ');
            logger.error(
                'Deck import failed: unknown cards %s in deck %s',
                names,
                deckResponse.data.id
            );

            const error = new Error(`This deck contains cards that aren't supported yet: ${names}`);
            error.unknownCards = unknownCards;
            throw error;
        }

        const toAdd = [];
        for (const card of cards) {
            if (card.enhancements) {
                for (let i = 0; i < card.count - 1; i++) {
                    const cardToAdd = Object.assign({}, card);

                    cardToAdd.enhancements = enhancementsByCardId[card.uuid][i + 1];
                    // Preserve sortOverride for enhanced cards
                    if (card.sortOverride !== undefined) {
                        cardToAdd.sortOverride = card.sortOverride;
                    }

                    cardToAdd.count = 1;
                    toAdd.push(cardToAdd);
                }

                card.enhancements = enhancementsByCardId[card.uuid][0];
                card.count = 1;
            }
        }

        cards = cards.concat(toAdd);

        // Auto-assign prophecy IDs based on sort_override order (first two = 1, second two = 2)
        const prophecyCards = cards.filter(
            (card) => allCards[card.id] && allCards[card.id].type === 'prophecy'
        );
        if (prophecyCards.length === 4) {
            // Sort prophecy cards by sort_override field from API
            prophecyCards.sort((a, b) => {
                const aSort =
                    a.sortOverride !== undefined && a.sortOverride !== null
                        ? a.sortOverride
                        : Infinity;
                const bSort =
                    b.sortOverride !== undefined && b.sortOverride !== null
                        ? b.sortOverride
                        : Infinity;
                return aSort - bSort;
            });
            // First two prophecies get prophecyId 1, second two get prophecyId 2
            prophecyCards[0].prophecyId = 1;
            prophecyCards[1].prophecyId = 1;
            prophecyCards[2].prophecyId = 2;
            prophecyCards[3].prophecyId = 2;
        }

        const uuid = deckResponse.data.id;

        const accolades = (deckResponse._linked.accolades || [])
            .filter((a) => a.visible)
            .map((a) => ({ id: a.id, name: a.name, image: a.image }));

        return {
            expansion: deckResponse.data.expansion,
            username: username,
            uuid: uuid,
            identity: deckResponse.data.name
                .toLowerCase()
                .replace(/[,?.!"„""]/gi, '')
                .replace(/[ '']/gi, '-'),
            cardback: '',
            name: deckResponse.data.name,
            houses: deckResponse.data._links.houses.map((house) =>
                house.replace(' ', '').toLowerCase()
            ),
            cards: cards,
            accolades: accolades,
            lastUpdated: new Date()
        };
    }

    async refreshAccolades(deckId, user) {
        const deck = await this.getById(deckId);
        if (!deck) {
            throw new Error('Deck not found');
        }

        if (deck.username !== user.username) {
            throw new Error('Unauthorized');
        }

        const deckResponse = await this.fetchDeckResponse(deck.uuid);

        const accolades = (deckResponse._linked.accolades || [])
            .filter((a) => a.visible)
            .map((a) => ({ id: a.id, name: a.name, image: a.image }));

        const existingAccolades = await db.query(
            'SELECT "AccoladeId", "Shown" FROM "DeckAccolades" WHERE "DeckId" = $1',
            [deckId]
        );
        const shownMap = {};
        for (const existing of existingAccolades) {
            shownMap[existing.AccoladeId] = existing.Shown;
        }

        const resultShownMap = {};
        try {
            await db.transaction(async (client) => {
                await db.queryTran(client, 'DELETE FROM "DeckAccolades" WHERE "DeckId" = $1', [
                    deckId
                ]);

                if (accolades.length === 0) {
                    return;
                }

                let shownCount = 0;
                const accoladeParams = [];
                for (const accolade of accolades) {
                    let shown = shownMap[accolade.id];
                    if (shown === undefined) {
                        shown = shownCount < 3;
                        if (shown) {
                            shownCount++;
                        }
                    }
                    resultShownMap[accolade.id] = shown;
                    accoladeParams.push(deckId, accolade.id, accolade.name, accolade.image, shown);
                }

                await db.queryTran(
                    client,
                    `INSERT INTO "DeckAccolades" ("DeckId", "AccoladeId", "Name", "ImageUrl", "Shown") VALUES ${expand(
                        accolades.length,
                        5
                    )}`,
                    accoladeParams
                );
            });
        } catch (err) {
            logger.error('Failed to refresh accolades', err);
            throw new Error('Failed to update accolades in database');
        }

        return withLocalImages(
            accolades.map((a) => ({
                ...a,
                shown: resultShownMap[a.id] || false
            }))
        );
    }

    async updateAccoladeShown(deckId, accoladeId, shown, user) {
        const deck = await this.getById(deckId);
        if (!deck) {
            throw new Error('Deck not found');
        }

        if (deck.username !== user.username) {
            throw new Error('Unauthorized');
        }

        if (shown) {
            const shownCount = await db.query(
                'SELECT COUNT(*) as count FROM "DeckAccolades" WHERE "DeckId" = $1 AND "Shown" = true',
                [deckId]
            );
            if (shownCount[0].count >= 3) {
                throw new Error('Maximum of 3 accolades can be shown');
            }
        }

        await db.query(
            'UPDATE "DeckAccolades" SET "Shown" = $1 WHERE "DeckId" = $2 AND "AccoladeId" = $3',
            [shown, deckId, accoladeId]
        );
    }

    /**
     * Keeps the Master Vault response for a deck, so decks can be checked or re-imported later
     * without fetching them again. Cards are stored once each, as most are shared between decks.
     */
    async saveMasterVaultResponse(deckResponse) {
        const cards = [
            ...new Map((deckResponse._linked.cards || []).map((card) => [card.id, card])).values()
        ];
        const data = {
            data: deckResponse.data,
            _linked: { ...deckResponse._linked, cards: undefined }
        };

        try {
            await db.transaction(async (client) => {
                await db.queryTran(
                    client,
                    'INSERT INTO "MasterVaultDecks" ("Uuid", "Data", "FetchedAt") VALUES ($1, $2, $3) ' +
                        'ON CONFLICT ("Uuid") DO UPDATE SET "Data" = EXCLUDED."Data", "FetchedAt" = EXCLUDED."FetchedAt"',
                    [deckResponse.data.id, data, new Date()]
                );

                if (cards.length > 0) {
                    await db.queryTran(
                        client,
                        `INSERT INTO "MasterVaultCards" ("Id", "Card") VALUES ${expand(
                            cards.length,
                            2
                        )} ON CONFLICT ("Id") DO UPDATE SET "Card" = EXCLUDED."Card" ` +
                            'WHERE "MasterVaultCards"."Card" IS DISTINCT FROM EXCLUDED."Card"',
                        flatten(cards.map((card) => [card.id, card]))
                    );
                }
            });
        } catch (err) {
            // Only a record of the import, so the import carries on without it
            logger.error(
                'Failed to save Master Vault response for deck %s',
                deckResponse.data.id,
                err
            );
        }
    }

    /**
     * The stored Master Vault response for a deck, in the form the API returns it.
     * @param {string} uuid
     */
    async getMasterVaultResponse(uuid) {
        const decks = await db.query('SELECT "Data" FROM "MasterVaultDecks" WHERE "Uuid" = $1', [
            uuid
        ]);
        if (!decks || decks.length === 0) {
            return undefined;
        }

        const response = decks[0].Data;
        const cardIds = [...new Set(response.data._links.cards)];
        const cards = await db.query('SELECT "Card" FROM "MasterVaultCards" WHERE "Id" = ANY($1)', [
            cardIds
        ]);
        response._linked.cards = cards.map((card) => card.Card);

        return response;
    }

    mapDeck(deck) {
        return {
            expansion: deck.Expansion,
            id: deck.Id,
            identity: deck.Identity,
            isAlliance: !!deck.IsAlliance,
            isFavourite: !!deck.IsFavourite,
            name: deck.Name,
            lastUpdated: deck.LastUpdated,
            losses: deck.LoseCount,
            // Only queries that join "DeckStats" select the record columns; alliance decks have no record
            record:
                'RecordGames' in deck && !deck.IsAlliance
                    ? this.mapDeckRecord(deck.RecordGames, deck.RecordWins, deck.RecordDominantWins)
                    : undefined,
            usageCount: deck.DeckCount,
            username: deck.Username,
            uuid: deck.Uuid,
            verified: deck.Verified,
            wins: deck.WinCount,
            winRate: deck.WinRate
        };
    }
}

module.exports = DeckService;
