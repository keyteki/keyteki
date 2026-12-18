const EventEmitter = require('events');

const defaultDb = require('../db');

const DailyReportLimit = 10;
const DayMs = 24 * 60 * 60 * 1000;
const DismissedRetentionDays = 183;
const ActionedRetentionDays = 365;
const WarningRetentionDays = 365;
const UniqueViolation = '23505';
// Any number, as long as nothing else takes advisory locks under it
const ReportLimitLock = 5361;

const ReportColumns = `r."Id"::text AS "id", r."Source" AS "source", r."Reference" AS "reference",
    r."GameId" AS "gameId", r."Reason" AS "reason", r."Details" AS "details", r."Snapshot" AS "snapshot",
    r."Status" AS "status", r."CreatedAt" AS "createdAt", r."HandledAt" AS "handledAt",
    r."ModeratorNote" AS "moderatorNote", reporter."Username" AS "reporter",
    reported."Username" AS "reportedUser", reported."ChatBanned" AS "reportedUserChatBanned",
    reported."Disabled" AS "reportedUserDisabled", handler."Username" AS "handledBy",
    (SELECT count(*)::int FROM "Reports" o
        WHERE o."ReportedUserId" = r."ReportedUserId" AND o."Id" <> r."Id") AS "otherReports",
    (SELECT count(*)::int FROM "Reports" o
        WHERE o."ReportedUserId" = r."ReportedUserId" AND o."Id" <> r."Id" AND o."Status" = 'actioned') AS "otherReportsActioned",
    (SELECT count(DISTINCT o."ReporterId")::int FROM "Reports" o
        WHERE o."ReportedUserId" = r."ReportedUserId" AND o."Id" <> r."Id") AS "otherReporters",
    (SELECT count(*)::int FROM "Warnings" w
        WHERE w."UserId" = r."ReportedUserId" AND w."ReportId" IS DISTINCT FROM r."Id") AS "otherWarnings",
    (SELECT max(w."CreatedAt") FROM "Warnings" w
        WHERE w."UserId" = r."ReportedUserId" AND w."ReportId" IS DISTINCT FROM r."Id") AS "lastWarnedAt",
    (SELECT w."Term" FROM "Warnings" w
        -- Only a warning given as the report was closed, not one from before it was reopened
        WHERE w."ReportId" = r."Id" AND r."Status" = 'actioned' AND w."CreatedAt" = r."HandledAt"
        ORDER BY w."Id" DESC LIMIT 1) AS "warningTerm"`;

const ReportJoins = `JOIN "Users" reporter ON reporter."Id" = r."ReporterId"
    JOIN "Users" reported ON reported."Id" = r."ReportedUserId"
    LEFT JOIN "Users" handler ON handler."Id" = r."HandledById"`;

class ReportService extends EventEmitter {
    constructor(db = defaultDb) {
        super();

        this.db = db;
    }

    /**
     * @returns {Promise<{ id?: string, error?: 'self' | 'unknownuser' | 'limit' | 'duplicate' }>}
     */
    async createReport({
        reporter,
        reporterId: givenReporterId,
        reportedUsername,
        reportedUserId: givenReportedUserId,
        source,
        reference,
        gameId,
        reason,
        details,
        snapshot,
        now = new Date()
    }) {
        const reporterId = await this.findUserId(givenReporterId, reporter);
        const reportedId = await this.findUserId(givenReportedUserId, reportedUsername);
        if (!reporterId || !reportedId) {
            return { error: 'unknownuser' };
        }

        if (reporterId === reportedId) {
            return { error: 'self' };
        }

        const result = await this.db.transaction(async (client) => {
            await this.db.queryTran(client, 'SELECT pg_advisory_xact_lock($1, $2)', [
                ReportLimitLock,
                reporterId
            ]);

            const recent = await this.db.queryTran(
                client,
                'SELECT count(*)::int AS "Count" FROM "Reports" WHERE "ReporterId" = $1 AND "CreatedAt" > $2',
                [reporterId, new Date(now.getTime() - DayMs)]
            );
            if (recent[0].Count >= DailyReportLimit) {
                return { error: 'limit' };
            }

            const rows = await this.db.queryTran(
                client,
                `INSERT INTO "Reports" ("ReporterId", "ReportedUserId", "Source", "Reference", "GameId",
                "Reason", "Details", "Snapshot", "CreatedAt")
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT ("ReporterId", "Source", "Reference") WHERE "Status" = 'open' DO NOTHING
            RETURNING "Id"::text AS "id"`,
                [
                    reporterId,
                    reportedId,
                    source,
                    reference,
                    gameId ?? null,
                    reason,
                    details ?? null,
                    JSON.stringify(snapshot),
                    now
                ]
            );

            return rows.length === 0 ? { error: 'duplicate' } : { id: rows[0].id };
        });

        if (result.id) {
            this.emit('reportsChanged');
        }

        return result;
    }

    async findUserId(id, username) {
        const rows = Number.isInteger(id)
            ? await this.db.query('SELECT "Id" FROM "Users" WHERE "Id" = $1', [id])
            : await this.db.query('SELECT "Id" FROM "Users" WHERE lower("Username") = lower($1)', [
                  username
              ]);

        return rows[0]?.Id;
    }

    async listReports(status, { limit = 50, offset = 0 } = {}) {
        const [reports, total] = await Promise.all([
            this.db.query(
                `SELECT ${ReportColumns} FROM "Reports" r ${ReportJoins}
                WHERE r."Status" = $1
                ORDER BY r."CreatedAt" ${status === 'open' ? 'ASC' : 'DESC'}, r."Id"
                LIMIT $2 OFFSET $3`,
                [status, limit, offset]
            ),
            this.db.query('SELECT count(*)::int AS "Count" FROM "Reports" WHERE "Status" = $1', [
                status
            ])
        ]);

        return { reports, total: total[0].Count };
    }

    async getReport(id) {
        const rows = await this.db.query(
            `SELECT ${ReportColumns} FROM "Reports" r ${ReportJoins} WHERE r."Id" = $1`,
            [id]
        );

        return rows[0];
    }

    async resolveReport(id, { status, note }, moderator, now = new Date()) {
        const open = status === 'open';
        let result;
        try {
            result = await this.db.transaction(async (client) => {
                // Only an open report can be closed and only a closed one reopened, so two moderators can't undo each other
                const rows = await this.db.queryTran(
                    client,
                    `UPDATE "Reports" SET "Status" = $2, "ModeratorNote" = $3, "HandledById" = $4, "HandledAt" = $5
                    WHERE "Id" = $1 AND ("Status" = 'open') = $6 RETURNING "ReportedUserId"`,
                    [id, status, note, open ? null : moderator.id, open ? null : now, !open]
                );
                if (rows.length === 0) {
                    const existing = await this.db.queryTran(
                        client,
                        'SELECT 1 FROM "Reports" WHERE "Id" = $1',
                        [id]
                    );

                    return existing.length > 0 ? { error: 'changed' } : {};
                }
                if (!open) {
                    return { found: true };
                }

                const withdrawn = await this.db.queryTran(
                    client,
                    'DELETE FROM "Warnings" WHERE "ReportId" = $1 AND "AcknowledgedAt" IS NULL RETURNING "Id"',
                    [id]
                );

                return {
                    found: true,
                    withdrawnFrom: withdrawn.length > 0 && rows[0].ReportedUserId
                };
            });
        } catch (err) {
            if (err.code === UniqueViolation) {
                return { error: 'alreadyopen' };
            }

            throw err;
        }
        if (result.error) {
            return { error: result.error };
        }
        if (!result.found) {
            return undefined;
        }

        this.emit('reportsChanged');
        if (result.withdrawnFrom) {
            this.emit('warningsChanged', result.withdrawnFrom);
        }

        return { report: await this.getReport(id) };
    }

    /**
     * @returns {Promise<{ report?: object, error?: 'notopen' | 'alreadywarned' } | undefined>}
     */
    async warnFromReport(id, { term, message, note }, moderator, now = new Date()) {
        const result = await this.db.transaction(async (client) => {
            const rows = await this.db.queryTran(
                client,
                'SELECT "ReportedUserId", "Status" FROM "Reports" WHERE "Id" = $1 FOR UPDATE',
                [id]
            );
            if (rows.length === 0) {
                return undefined;
            }
            if (rows[0].Status !== 'open') {
                return { error: 'notopen' };
            }

            const given = await this.db.queryTran(
                client,
                'SELECT 1 FROM "Warnings" WHERE "ReportId" = $1',
                [id]
            );
            if (given.length > 0) {
                return { error: 'alreadywarned' };
            }

            await this.db.queryTran(
                client,
                `INSERT INTO "Warnings" ("UserId", "ReportId", "Term", "Message", "IssuedById", "CreatedAt")
                VALUES ($1, $2, $3, $4, $5, $6)`,
                [rows[0].ReportedUserId, id, term, message, moderator.id, now]
            );
            await this.db.queryTran(
                client,
                `UPDATE "Reports" SET "Status" = 'actioned', "ModeratorNote" = $2, "HandledById" = $3, "HandledAt" = $4
                WHERE "Id" = $1`,
                [id, note, moderator.id, now]
            );

            return { userId: rows[0].ReportedUserId };
        });
        if (!result?.userId) {
            return result;
        }

        this.emit('reportsChanged');
        this.emit('warningsChanged', result.userId);

        return { report: await this.getReport(id) };
    }

    async getPendingWarning(userId) {
        const rows = await this.db.query(
            `SELECT "Id"::text AS "id", "Term" AS "term", "Message" AS "message", "CreatedAt" AS "createdAt"
            FROM "Warnings" WHERE "UserId" = $1 AND "AcknowledgedAt" IS NULL
            ORDER BY "CreatedAt", "Id" LIMIT 1`,
            [userId]
        );

        return rows[0];
    }

    async acknowledgeWarning(id, userId, now = new Date()) {
        const rows = await this.db.query(
            `UPDATE "Warnings" SET "AcknowledgedAt" = $3
            WHERE "Id" = $1 AND "UserId" = $2 AND "AcknowledgedAt" IS NULL RETURNING "Id"`,
            [id, userId, now]
        );

        return rows.length > 0;
    }

    async countOpen() {
        const rows = await this.db.query(
            `SELECT count(*)::int AS "Count" FROM "Reports" WHERE "Status" = 'open'`
        );

        return rows[0].Count;
    }

    async purgeOldReports(now = new Date()) {
        const before = (days) => new Date(now.getTime() - days * DayMs);
        const rows = await this.db.query(
            `DELETE FROM "Reports"
            WHERE ("Status" = 'dismissed' AND "HandledAt" < $1) OR ("Status" = 'actioned' AND "HandledAt" < $2)
            RETURNING "Id"`,
            [before(DismissedRetentionDays), before(ActionedRetentionDays)]
        );
        const warnings = await this.db.query(
            'DELETE FROM "Warnings" WHERE "CreatedAt" < $1 RETURNING "Id"',
            [before(WarningRetentionDays)]
        );

        return rows.length + warnings.length;
    }
}

module.exports = ReportService;
module.exports.DailyReportLimit = DailyReportLimit;
