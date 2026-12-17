const EventEmitter = require('events');

const defaultDb = require('../db');

const DailyReportLimit = 10;
const DayMs = 24 * 60 * 60 * 1000;
const DismissedRetentionDays = 183;
const ActionedRetentionDays = 365;
const UniqueViolation = '23505';
// Any number, as long as nothing else takes advisory locks under it
const ReportLimitLock = 5361;

const ReportColumns = `r."Id"::text AS "id", r."Source" AS "source", r."Reference" AS "reference",
    r."GameId" AS "gameId", r."Reason" AS "reason", r."Details" AS "details", r."Snapshot" AS "snapshot",
    r."Status" AS "status", r."CreatedAt" AS "createdAt", r."HandledAt" AS "handledAt",
    r."ModeratorNote" AS "moderatorNote", reporter."Username" AS "reporter",
    reported."Username" AS "reportedUser", reported."ChatBanned" AS "reportedUserChatBanned",
    reported."Disabled" AS "reportedUserDisabled", handler."Username" AS "handledBy"`;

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
        let rows;
        try {
            rows = await this.db.query(
                `UPDATE "Reports" SET "Status" = $2, "ModeratorNote" = $3, "HandledById" = $4, "HandledAt" = $5
                WHERE "Id" = $1 RETURNING "Id"`,
                [id, status, note, open ? null : moderator.id, open ? null : now]
            );
        } catch (err) {
            if (err.code === UniqueViolation) {
                return { error: 'alreadyopen' };
            }

            throw err;
        }
        if (rows.length === 0) {
            return undefined;
        }

        this.emit('reportsChanged');

        return { report: await this.getReport(id) };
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

        return rows.length;
    }
}

module.exports = ReportService;
module.exports.DailyReportLimit = DailyReportLimit;
