const { db, resetDatabase } = require('../helpers/database');
const ReportService = require('../../../../server/services/ReportService');
const UserService = require('../../../../server/services/UserService');
const MessageService = require('../../../../server/services/MessageService');
const { DailyReportLimit } = require('../../../../server/services/ReportService');

describe('ReportService', function () {
    const now = new Date('2026-12-16T12:00:00Z');
    const daysAgo = (days) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    /** @type {ReportService} */
    let service;
    let ids;

    const addUser = async (username) => {
        const rows = await db.query(
            `INSERT INTO "Users" ("Username", "Registered", "Verified") VALUES ($1, $2, true) RETURNING "Id"`,
            [username, now]
        );

        return rows[0].Id;
    };

    const report = (overrides = {}) => ({
        reporter: 'Alice',
        reportedUsername: 'Bob',
        source: 'lobby',
        reference: '1',
        reason: 'harassment',
        details: 'Called me names',
        snapshot: { messages: [{ id: 1, from: 'Bob', text: 'you are bad', reported: true }] },
        now,
        ...overrides
    });

    beforeEach(async function () {
        await resetDatabase();
        service = new ReportService();
        ids = {
            alice: await addUser('Alice'),
            bob: await addUser('Bob'),
            moderator: await addUser('Moderator')
        };
    });

    it('should save a report and list it as open', async function () {
        const changed = vi.fn();
        service.on('reportsChanged', changed);

        const { id } = await service.createReport(report());
        const { reports, total } = await service.listReports('open');

        expect(changed).toHaveBeenCalledTimes(1);
        expect(total).toBe(1);
        expect(reports).toEqual([
            expect.objectContaining({
                id,
                source: 'lobby',
                reference: '1',
                reason: 'harassment',
                details: 'Called me names',
                status: 'open',
                reporter: 'Alice',
                reportedUser: 'Bob',
                reportedUserChatBanned: false,
                snapshot: report().snapshot,
                handledBy: null
            })
        ]);
    });

    it('should find users whatever the case of their names', async function () {
        const result = await service.createReport(
            report({ reporter: 'alice', reportedUsername: 'BOB' })
        );

        expect(result.id).toBeDefined();
    });

    it('should refuse a report of yourself or of someone who does not exist', async function () {
        expect(await service.createReport(report({ reportedUsername: 'alice' }))).toEqual({
            error: 'self'
        });
        expect(await service.createReport(report({ reportedUsername: 'Nobody' }))).toEqual({
            error: 'unknownuser'
        });
    });

    it('should only take one open report of the same thing from each person', async function () {
        await service.createReport(report());

        expect(await service.createReport(report())).toEqual({ error: 'duplicate' });
        expect((await service.createReport(report({ reference: '2' }))).id).toBeDefined();
        expect(
            (await service.createReport(report({ source: 'user', reference: 'bob' }))).id
        ).toBeDefined();
    });

    it('should take a new report of the same thing once the last one is closed', async function () {
        const { id } = await service.createReport(report());
        await service.resolveReport(id, { status: 'dismissed', note: null }, { id: ids.moderator });

        expect((await service.createReport(report())).id).toBeDefined();
    });

    it('should limit how many reports one person sends in a day', async function () {
        for (let i = 0; i < DailyReportLimit; i++) {
            await service.createReport(report({ reference: `${i}` }));
        }

        expect(await service.createReport(report({ reference: 'next' }))).toEqual({
            error: 'limit'
        });

        const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000 + 1);
        expect(
            (await service.createReport(report({ reference: 'next', now: tomorrow }))).id
        ).toBeDefined();
    });

    it('should record who closed a report and clear it when reopened', async function () {
        const { id } = await service.createReport(report());

        const closed = await service.resolveReport(
            id,
            { status: 'actioned', note: 'Banned from chat' },
            { id: ids.moderator },
            now
        );

        expect(closed.report).toEqual(
            expect.objectContaining({
                status: 'actioned',
                moderatorNote: 'Banned from chat',
                handledBy: 'Moderator',
                handledAt: now
            })
        );
        expect(await service.countOpen()).toBe(0);
        expect((await service.listReports('actioned')).total).toBe(1);

        const reopened = await service.resolveReport(
            id,
            { status: 'open', note: null },
            { id: ids.moderator }
        );

        expect(reopened.report).toEqual(
            expect.objectContaining({ status: 'open', handledBy: null, handledAt: null })
        );
        expect(await service.countOpen()).toBe(1);
    });

    it('should not reopen a report when the same reporter has reported it again', async function () {
        const { id } = await service.createReport(report());
        await service.resolveReport(id, { status: 'dismissed', note: null }, { id: ids.moderator });
        await service.createReport(report());

        expect(
            await service.resolveReport(id, { status: 'open', note: null }, { id: ids.moderator })
        ).toEqual({ error: 'alreadyopen' });
        expect(await service.countOpen()).toBe(1);
    });

    it('should not let two moderators undo each other', async function () {
        const { id } = await service.createReport(report());
        await service.resolveReport(id, { status: 'dismissed', note: null }, { id: ids.moderator });

        expect(
            await service.resolveReport(
                id,
                { status: 'actioned', note: null },
                { id: ids.moderator }
            )
        ).toEqual({ error: 'changed' });
        await service.resolveReport(id, { status: 'open', note: null }, { id: ids.moderator });
        expect(
            await service.resolveReport(id, { status: 'open', note: null }, { id: ids.moderator })
        ).toEqual({ error: 'changed' });
        expect((await service.getReport(id)).status).toBe('open');
    });

    it('should not find a report that does not exist', async function () {
        expect(await service.getReport('999')).toBeUndefined();
        expect(
            await service.resolveReport('999', { status: 'dismissed' }, { id: ids.moderator })
        ).toBeUndefined();
    });

    it('should delete closed reports once they are past keeping, but never open ones', async function () {
        const close = async (reference, status, closedDaysAgo) => {
            const { id } = await service.createReport(report({ reference, now: daysAgo(400) }));
            await service.resolveReport(
                id,
                { status, note: null },
                { id: ids.moderator },
                daysAgo(closedDaysAgo)
            );

            return id;
        };

        const oldDismissed = await close('a', 'dismissed', 200);
        const recentDismissed = await close('b', 'dismissed', 100);
        const oldActioned = await close('c', 'actioned', 400);
        const recentActioned = await close('d', 'actioned', 200);
        const { id: open } = await service.createReport(
            report({ reference: 'e', now: daysAgo(400) })
        );

        expect(await service.purgeOldReports(now)).toBe(2);

        const remaining = await db.query('SELECT "Id"::text AS "id" FROM "Reports" ORDER BY "Id"');
        expect(remaining.map((row) => row.id)).toEqual([recentDismissed, recentActioned, open]);
        expect([oldDismissed, oldActioned]).not.toContain(open);
    });

    it('should file a report against the account even after the player renames', async function () {
        await db.query('UPDATE "Users" SET "Username" = \'Renamed\' WHERE "Id" = $1', [ids.bob]);

        const { id } = await service.createReport(report({ reportedUserId: ids.bob }));

        expect((await service.getReport(id)).reportedUser).toBe('Renamed');
    });

    it('should refuse a report about yourself under another name', async function () {
        expect(
            await service.createReport(
                report({ reportedUsername: 'Someone', reportedUserId: ids.alice })
            )
        ).toEqual({ error: 'self' });
    });

    it('should keep to the daily limit when reports arrive together', async function () {
        const results = await Promise.all(
            Array.from({ length: DailyReportLimit + 5 }, (_, i) =>
                service.createReport(report({ reference: String(i) }))
            )
        );

        expect(results.filter((result) => result.id)).toHaveLength(DailyReportLimit);
        expect(results.filter((result) => result.error === 'limit')).toHaveLength(5);
    });

    describe('lobby message snapshots', function () {
        const post = async (posterId, text, time = now) => {
            const rows = await db.query(
                'INSERT INTO "Messages" ("Text", "PostedTime", "PosterId") VALUES ($1, $2, $3) RETURNING "Id"',
                [text, time, posterId]
            );

            return rows[0].Id;
        };

        it('should keep the messages before the reported one that were posted at the same time', async function () {
            await post(ids.alice, 'first', daysAgo(1));
            await post(ids.alice, 'same time before');
            const reported = await post(ids.bob, 'reported');
            for (let i = 0; i < 25; i++) {
                await post(ids.alice, `same time after ${i}`);
            }

            const snapshot = await new MessageService().getReportSnapshot(reported, 'Alice');

            expect(snapshot.from).toBe('Bob');
            expect(snapshot.messages.map((message) => message.text)).toEqual([
                'first',
                'same time before',
                'reported'
            ]);
            expect(snapshot.messages.at(-1).reported).toBe(true);
        });
    });

    describe('chat bans', function () {
        it('should ban and unban a user from chat and say so', async function () {
            const userService = new UserService();
            const changed = vi.fn();
            userService.on('onChatBanChanged', changed);

            expect(await userService.setChatBanned('bob', true)).toBe(true);
            expect((await userService.getUserById(ids.bob)).chatBanned).toBe(true);
            expect(changed).toHaveBeenCalledWith({ username: 'Bob', chatBanned: true });

            const { id } = await service.createReport(report());
            expect((await service.getReport(id)).reportedUserChatBanned).toBe(true);

            await userService.setChatBanned('Bob', false);
            expect((await userService.getUserById(ids.bob)).chatBanned).toBe(false);
        });

        it('should say when there is no such user', async function () {
            expect(await new UserService().setChatBanned('Nobody', true)).toBe(false);
        });

        it('should look up who is banned from chat by account', async function () {
            const userService = new UserService();
            await userService.setChatBanned('Bob', true);

            const bans = await userService.getChatBans([ids.alice, ids.bob]);

            expect(bans).toEqual(
                new Map([
                    [ids.alice, false],
                    [ids.bob, true]
                ])
            );
        });
    });

    describe('warnings', function () {
        const moderator = () => ({ id: ids.moderator });
        const warning = { term: 'harassment', message: 'Keep it civil', note: 'First time' };

        it('should warn the reported player and close the report as actioned', async function () {
            const warned = vi.fn();
            service.on('warningsChanged', warned);
            const { id } = await service.createReport(report());

            const { report: closed } = await service.warnFromReport(id, warning, moderator(), now);

            expect(warned).toHaveBeenCalledWith(ids.bob);
            expect(closed).toEqual(
                expect.objectContaining({
                    status: 'actioned',
                    moderatorNote: 'First time',
                    handledBy: 'Moderator',
                    warningTerm: 'harassment',
                    otherWarnings: 0
                })
            );
            expect(await service.getPendingWarning(ids.bob)).toEqual({
                id: expect.any(String),
                term: 'harassment',
                message: 'Keep it civil',
                createdAt: now
            });
        });

        it('should not warn from a report that is closed or does not exist', async function () {
            const { id } = await service.createReport(report());
            await service.resolveReport(id, { status: 'dismissed', note: null }, moderator());

            expect(await service.warnFromReport(id, warning, moderator())).toEqual({
                error: 'notopen'
            });
            expect(await service.warnFromReport('999999', warning, moderator())).toBeUndefined();
            expect(await service.getPendingWarning(ids.bob)).toBeUndefined();
        });

        it('should withdraw a warning the player has not seen when its report is reopened', async function () {
            const changed = vi.fn();
            const { id } = await service.createReport(report());
            await service.warnFromReport(id, warning, moderator(), daysAgo(1));
            service.on('warningsChanged', changed);

            await service.resolveReport(id, { status: 'open', note: null }, moderator());

            expect(changed).toHaveBeenCalledWith(ids.bob);
            expect(await service.getPendingWarning(ids.bob)).toBeUndefined();

            await service.resolveReport(id, { status: 'actioned', note: null }, moderator(), now);

            expect(await service.getReport(id)).toEqual(
                expect.objectContaining({ status: 'actioned', warningTerm: null })
            );
        });

        it('should keep a warning the player has seen, and not warn twice for one report', async function () {
            const { id } = await service.createReport(report());
            await service.warnFromReport(id, warning, moderator(), daysAgo(1));
            const seen = await service.getPendingWarning(ids.bob);
            await service.acknowledgeWarning(seen.id, ids.bob);

            await service.resolveReport(id, { status: 'open', note: null }, moderator());

            expect(await service.warnFromReport(id, warning, moderator())).toEqual({
                error: 'alreadywarned'
            });
            const rows = await db.query('SELECT count(*)::int AS "Count" FROM "Warnings"');
            expect(rows[0].Count).toBe(1);
            expect((await service.getReport(id)).status).toBe('open');
        });

        it('should show warnings oldest first until each is acknowledged by its player', async function () {
            const first = await service.createReport(report());
            const second = await service.createReport(report({ reference: '2' }));
            await service.warnFromReport(first.id, warning, moderator(), daysAgo(2));
            await service.warnFromReport(
                second.id,
                { ...warning, term: 'spam' },
                moderator(),
                daysAgo(1)
            );

            const pending = await service.getPendingWarning(ids.bob);
            expect(pending.term).toBe('harassment');
            expect(await service.acknowledgeWarning(pending.id, ids.alice)).toBe(false);
            expect(await service.acknowledgeWarning(pending.id, ids.bob)).toBe(true);
            expect(await service.acknowledgeWarning(pending.id, ids.bob)).toBe(false);

            expect((await service.getPendingWarning(ids.bob)).term).toBe('spam');
        });

        it("should show the reported player's other reports and warnings", async function () {
            await addUser('Charlie');
            const first = await service.createReport(report());
            await service.createReport(report({ reference: '2' }));
            const third = await service.createReport(report({ reporter: 'Charlie' }));
            await service.warnFromReport(first.id, warning, moderator(), daysAgo(3));

            const shown = await service.getReport(third.id);

            expect(shown).toEqual(
                expect.objectContaining({
                    otherReports: 2,
                    otherReportsActioned: 1,
                    otherReporters: 1,
                    otherWarnings: 1,
                    lastWarnedAt: daysAgo(3),
                    warningTerm: null
                })
            );
        });

        it('should delete warnings a year after they were given', async function () {
            const old = await service.createReport(report());
            const recent = await service.createReport(report({ reference: '2' }));
            await service.warnFromReport(old.id, warning, moderator(), daysAgo(366));
            await service.warnFromReport(recent.id, warning, moderator(), daysAgo(364));

            await service.purgeOldReports(now);

            const rows = await db.query('SELECT "ReportId" FROM "Warnings"');
            expect(rows).toEqual([{ ReportId: Number(recent.id) }]);
        });
    });
});
