const { db, resetDatabase } = require('../helpers/database');
const ConfigService = require('../../../../server/services/ConfigService');
const UserService = require('../../../../server/services/UserService');

describe('UserService', function () {
    /** @type {UserService} */
    let userService;
    /** @type {{ id: number }} */
    let added;

    beforeEach(async function () {
        await resetDatabase();
        userService = new UserService(new ConfigService());
        added = await userService.addUser({
            username: 'Player',
            password: 'hash',
            email: 'player@example.com',
            registered: new Date(),
            registerIp: '127.0.0.1',
            verified: true
        });
    });

    it('should find an added user by username, ignoring case, with the column defaults', async function () {
        const user = /** @type {any} */ (await userService.getUserByUsername('player'));

        expect(user.id).toBe(added.id);
        expect(user.email).toBe('player@example.com');
        expect(user.settings.background).toBe('Brobnar');
        expect(user.settings.optionSettings.emailUpdates).toBe(true);
    });

    it('should save the board settings, and keep them when a save has none', async function () {
        const user = await userService.getUserById(added.id);
        const details = user.getDetails();
        details.settings.hud = { cards: 1.2, keyboardShortcuts: false };
        await userService.update(details);
        expect((await userService.getUserById(added.id)).getDetails().settings.hud).toEqual({
            cards: 1.2,
            keyboardShortcuts: false
        });

        delete details.settings.hud;
        await userService.update(details);
        expect((await userService.getUserById(added.id)).getDetails().settings.hud).toEqual({
            cards: 1.2,
            keyboardShortcuts: false
        });
    });

    it('should report the username and email as taken', async function () {
        expect(await userService.doesUserExist('PLAYER')).toBe(true);
        expect(await userService.doesEmailExist('player@example.com')).toBe(true);
        expect(await userService.doesUserExist('someone-else')).toBe(false);
    });

    it('should keep the reference data the baseline migration added', async function () {
        const [{ count }] = await db.query('SELECT count(*)::int AS count FROM "Roles"');

        expect(count).toBeGreaterThan(0);
    });

    it('should activate an unverified user and clear the activation token', async function () {
        const { id } = await userService.addUser({
            username: 'Unverified',
            password: 'hash',
            email: 'unverified@example.com',
            registered: new Date(),
            registerIp: '127.0.0.1',
            verified: false,
            activationToken: 'token',
            activationTokenExpiry: new Date()
        });

        await userService.activateUser({ id });

        const user = /** @type {any} */ (await userService.getUserById(id));
        expect(user.verified).toBe(true);
        expect(user.activationToken).toBeNull();
        expect(user.activationTokenExpiry).toBeNull();
    });

    describe('custom backgrounds', function () {
        const image = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

        it('should store a background and give the user its url', async function () {
            const token = await userService.setCustomBackground(added, {
                contentType: 'image/png',
                image
            });

            const user = /** @type {any} */ (await userService.getUserByUsername('Player'));
            expect(token).toMatch(/^[a-f0-9]{32}$/);
            expect(user.settings.customBackgroundUrl).toBe(`/api/backgrounds/${token}`);
            expect(await userService.getCustomBackground(token)).toEqual({
                contentType: 'image/png',
                image
            });
        });

        it('should replace the background under a new token', async function () {
            const first = await userService.setCustomBackground(added, {
                contentType: 'image/png',
                image
            });
            const second = await userService.setCustomBackground(added, {
                contentType: 'image/webp',
                image: Buffer.from('RIFF')
            });

            expect(second).not.toBe(first);
            expect(await userService.getCustomBackground(first)).toBeUndefined();
            expect((await userService.getCustomBackground(second)).contentType).toBe('image/webp');
        });

        it('should replace a background from before UserBackgrounds', async function () {
            await db.query('UPDATE "Users" SET "Settings_CustomBackground" = $1 WHERE "Id" = $2', [
                'player-old',
                added.id
            ]);
            expect(
                /** @type {any} */ (await userService.getUserByUsername('Player')).settings
                    .customBackgroundUrl
            ).toBe('/img/bgs/player-old.png');

            const token = await userService.setCustomBackground(added, {
                contentType: 'image/png',
                image
            });

            const user = /** @type {any} */ (await userService.getUserByUsername('Player'));
            expect(user.settings.customBackground).toBeNull();
            expect(user.settings.customBackgroundUrl).toBe(`/api/backgrounds/${token}`);
        });

        it('should not bring back an old background from a profile saved during an upload', async function () {
            await db.query('UPDATE "Users" SET "Settings_CustomBackground" = $1 WHERE "Id" = $2', [
                'player-old',
                added.id
            ]);
            const stale = (await userService.getUserById(added.id)).getDetails();

            await userService.setCustomBackground(added, { contentType: 'image/png', image });
            await userService.update(stale);

            const user = /** @type {any} */ (await userService.getUserByUsername('Player'));
            expect(user.settings.customBackground).toBeNull();
        });

        it('should remove the background and move a saved custom choice back to the default', async function () {
            const token = await userService.setCustomBackground(added, {
                contentType: 'image/png',
                image
            });
            await db.query(
                `UPDATE "Users" SET "Settings_Background" = 'custom', "Settings_CardSize" = 'large' WHERE "Id" = $1`,
                [added.id]
            );

            await userService.removeCustomBackground(added);

            const user = /** @type {any} */ (await userService.getUserByUsername('Player'));
            expect(user.settings.customBackgroundUrl).toBeNull();
            expect(user.settings.background).toBe('Brobnar');
            expect(user.settings.cardSize).toBe('large');
            expect(await userService.getCustomBackground(token)).toBeUndefined();
        });

        it('should delete the background when the account is deleted', async function () {
            const token = await userService.setCustomBackground(added, {
                contentType: 'image/png',
                image
            });

            await userService.anonymizeUser(added);

            expect(await userService.getCustomBackground(token)).toBeUndefined();
        });
    });
});
