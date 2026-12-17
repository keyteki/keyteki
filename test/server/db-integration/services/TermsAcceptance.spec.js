const { db, resetDatabase } = require('../helpers/database');
const UserService = require('../../../../server/services/UserService');
const { CurrentTermsVersion } = require('../../../../server/terms');

describe('Accepting the terms', function () {
    /** @type {UserService} */
    let service;

    beforeEach(async function () {
        await resetDatabase();
        service = new UserService();
    });

    it('should ask an existing user to accept the terms until they do', async function () {
        const rows = await db.query(
            `INSERT INTO "Users" ("Username", "Registered", "Verified") VALUES ('Existing', NOW(), true) RETURNING "Id"`
        );
        const id = rows[0].Id;

        expect((await service.getUserById(id)).mustAcceptTerms).toBe(true);

        const now = new Date('2026-12-16T12:00:00Z');
        await service.acceptTerms(id, CurrentTermsVersion, now);

        const user = await service.getUserById(id);
        expect(user.mustAcceptTerms).toBe(false);
        expect(user.getWireSafeDetails().mustAcceptTerms).toBe(false);
        const [saved] = await db.query('SELECT "TermsAcceptedAt" FROM "Users" WHERE "Id" = $1', [
            id
        ]);
        expect(saved.TermsAcceptedAt.getTime()).toBe(now.getTime());
    });

    it('should ask again when the terms change', async function () {
        const rows = await db.query(
            `INSERT INTO "Users" ("Username", "Registered", "Verified") VALUES ('Existing', NOW(), true) RETURNING "Id"`
        );
        await service.acceptTerms(rows[0].Id, CurrentTermsVersion - 1);

        expect((await service.getUserById(rows[0].Id)).getWireSafeDetails().mustAcceptTerms).toBe(
            true
        );
    });

    it('should count registering as accepting the terms', async function () {
        const user = await service.addUser({
            username: 'Newcomer',
            password: 'hash',
            email: 'newcomer@example.com',
            registered: new Date(),
            avatar: 'Newcomer',
            verified: true,
            termsVersion: CurrentTermsVersion
        });

        expect((await service.getUserById(user.id)).mustAcceptTerms).toBe(false);
    });
});
