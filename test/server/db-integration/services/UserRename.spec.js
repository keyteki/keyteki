const { db, resetDatabase } = require('../helpers/database');
const UserService = require('../../../../server/services/UserService');

describe('Renaming users', function () {
    /** @type {UserService} */
    let service;
    let ids;

    const addUser = async (username) => {
        const rows = await db.query(
            `INSERT INTO "Users" ("Username", "Registered", "Verified") VALUES ($1, NOW(), true) RETURNING "Id"`,
            [username]
        );

        return rows[0].Id;
    };

    const blockListOf = async (userId) =>
        (await db.query('SELECT "Entry" FROM "BlockList" WHERE "UserId" = $1', [userId])).map(
            (row) => row.Entry
        );

    beforeEach(async function () {
        await resetDatabase();
        service = new UserService();
        ids = { rude: await addUser('RudeName'), other: await addUser('Other') };
        await db.query(`INSERT INTO "BlockList" ("UserId", "Entry") VALUES ($1, 'rudename')`, [
            ids.other
        ]);
        await db.query(
            `INSERT INTO "RefreshToken" ("UserId", "Token", "Expiry", "LastUsed") VALUES ($1, 'token', NOW() + interval '1 day', NOW())`,
            [ids.rude]
        );
    });

    it('should rename a user, keep blocks of them and sign them out', async function () {
        const renamed = vi.fn();
        service.on('onUserRenamed', renamed);

        const result = await service.forceRename('rudename', 'player-123456');

        expect(result).toEqual({ oldUsername: 'RudeName', username: 'player-123456' });
        expect((await service.getUserById(ids.rude)).username).toBe('player-123456');
        expect(await blockListOf(ids.other)).toEqual(['player-123456']);
        expect(
            await db.query('SELECT 1 FROM "RefreshToken" WHERE "UserId" = $1', [ids.rude])
        ).toEqual([]);
        expect(renamed).toHaveBeenCalledWith({
            oldUsername: 'RudeName',
            newUsername: 'player-123456',
            forced: true
        });
    });

    it('should refuse a name someone else has, whatever its case', async function () {
        expect(await service.forceRename('RudeName', 'OTHER')).toEqual({
            error: 'An account with that name already exists, please choose another'
        });
        expect((await service.getUserById(ids.rude)).username).toBe('RudeName');
    });

    it('should let a user be renamed to a different case of their own name', async function () {
        expect((await service.forceRename('RudeName', 'rudename')).username).toBe('rudename');
    });

    it('should refuse to rename a user to the name they already have', async function () {
        const renamed = vi.fn();
        service.on('onUserRenamed', renamed);

        expect(await service.forceRename('rudename', 'RudeName')).toEqual({
            error: 'That is already their username'
        });
        expect(renamed).not.toHaveBeenCalled();
        expect(
            await db.query('SELECT 1 FROM "RefreshToken" WHERE "UserId" = $1', [ids.rude])
        ).toHaveLength(1);
    });

    it('should say when there is no such user', async function () {
        expect(await service.forceRename('Nobody', 'player-1')).toEqual({
            error: 'User not found'
        });
    });

    it('should move blocks when a player renames themselves', async function () {
        const renamed = vi.fn();
        service.on('onUserRenamed', renamed);

        await service.moveBlocklistEntries('RudeName', 'NicerName');

        expect(await blockListOf(ids.other)).toEqual(['nicername']);
        expect(renamed).toHaveBeenCalledWith({
            oldUsername: 'RudeName',
            newUsername: 'NicerName',
            forced: false
        });
    });
});
