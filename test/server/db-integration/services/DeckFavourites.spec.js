const { db, resetDatabase } = require('../helpers/database');
const ConfigService = require('../../../../server/services/ConfigService');
const DeckService = require('../../../../server/services/DeckService');
const UserService = require('../../../../server/services/UserService');

describe('DeckService favourites', function () {
    /** @type {DeckService} */
    let service;
    let player;

    const addDeck = async (name, lastUpdated) => {
        const [deck] = await db.query(
            'INSERT INTO "Decks" ("UserId", "Uuid", "Identity", "Name", "Banned", "IncludeInSealed", "LastUpdated", "ExpansionId") ' +
                'VALUES ($1, $2, $2, $2, false, false, $3, (SELECT min("Id") FROM "Expansions")) RETURNING "Id"',
            [player.id, name, lastUpdated]
        );

        return deck.Id;
    };

    const deckNames = (decks) => decks.map((deck) => deck.name);

    beforeEach(async function () {
        await resetDatabase();
        service = new DeckService(new ConfigService());
        player = await new UserService(new ConfigService()).addUser({
            username: 'Player',
            password: 'hash',
            email: 'player@example.com',
            registered: new Date(),
            registerIp: '127.0.0.1',
            verified: true
        });
    });

    it('should toggle a deck between favourite and not', async function () {
        const deck = await addDeck('Deck', new Date());

        expect((await service.getById(deck)).isFavourite).toBe(false);
        expect(await service.toggleFavourite(deck)).toBe(true);
        expect((await service.getById(deck)).isFavourite).toBe(true);
        expect(await service.toggleFavourite(deck)).toBe(false);
        expect((await service.getById(deck)).isFavourite).toBe(false);
    });

    it('should list favourites first, newest first within each group', async function () {
        await addDeck('Oldest', new Date('2026-01-01'));
        const oldFavourite = await addDeck('Old favourite', new Date('2026-02-01'));
        await addDeck('Newest', new Date('2026-04-01'));
        const newFavourite = await addDeck('New favourite', new Date('2026-03-01'));

        await service.toggleFavourite(oldFavourite);
        await service.toggleFavourite(newFavourite);

        const decks = await service.findForUser(player, {
            page: 1,
            pageSize: 10,
            sort: 'isFavourite',
            sortDir: 'desc',
            filter: []
        });

        expect(deckNames(decks)).toEqual(['New favourite', 'Old favourite', 'Newest', 'Oldest']);
        expect(decks.map((deck) => deck.isFavourite)).toEqual([true, true, false, false]);
    });
});
