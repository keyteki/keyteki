const EventEmitter = require('events');

const logger = require('../log.js');
const db = require('../db');

const ReportContextMessages = 20;

class MessageService extends EventEmitter {
    async addMessage(message, user) {
        let ret;
        try {
            ret = await db.query(
                'INSERT INTO "Messages" ("Text", "PostedTime", "PosterId") VALUES ($1, $2, $3) RETURNING "Id"',
                [message.message, message.time, user.id]
            );
        } catch (err) {
            logger.error('Unable to insert message', err);
            throw new Error('Unable to insert message');
        }

        message.id = ret[0].Id;

        return message;
    }

    async getLastMessagesForUser(user) {
        let messages;

        try {
            messages = await db.query(
                'SELECT m.*, u."Username" AS "Poster", u."Disabled" AS "PosterDisabled", role."Name" AS "Role", ud."Username" AS "DeletedBy", u."Settings_Avatar" AS "Avatar" FROM "Messages" m ' +
                    'JOIN "Users" u ON u."Id" = m."PosterId" ' +
                    'LEFT JOIN LATERAL ( ' +
                    '    SELECT r."Name" ' +
                    '    FROM "UserRoles" ur ' +
                    '    JOIN "Roles" r ON r."Id" = ur."RoleId" ' +
                    '    WHERE ur."UserId" = u."Id" ' +
                    "      AND r.\"Name\" IN ('Bot', 'Admin', 'Supporter', 'Contributor', 'TournamentWinner', 'PreviousTournamentWinner') " +
                    '    ORDER BY CASE r."Name" ' +
                    "        WHEN 'Bot' THEN 0 " +
                    "        WHEN 'Admin' THEN 1 " +
                    "        WHEN 'TournamentWinner' THEN 2 " +
                    "        WHEN 'PreviousTournamentWinner' THEN 3 " +
                    "        WHEN 'Contributor' THEN 4 " +
                    "        WHEN 'Supporter' THEN 5 " +
                    '        ELSE 6 END ' +
                    '    LIMIT 1 ' +
                    ') role ON true ' +
                    'LEFT JOIN "Users" ud ON ud."Id" = m."DeletedById" ' +
                    'ORDER BY "PostedTime" DESC ' +
                    'LIMIT 100'
            );
        } catch (err) {
            logger.error('Unable to fetch messages', err);
            return [];
        }

        return messages.map((m) => this.mapMessage(m, user));
    }

    async getReportSnapshot(messageId, reporterName) {
        const rows = await db.query(
            'SELECT m."Id", m."Text", m."PostedTime", m."Deleted", u."Username" FROM "Messages" m ' +
                'JOIN "Users" u ON u."Id" = m."PosterId" ' +
                'WHERE m."PostedTime" <= (SELECT "PostedTime" FROM "Messages" WHERE "Id" = $1) ' +
                'ORDER BY m."PostedTime" DESC, m."Id" DESC LIMIT $2',
            [messageId, ReportContextMessages + 1]
        );
        const reported = rows.find((row) => row.Id === messageId);
        if (!reported || reported.Username === reporterName) {
            return undefined;
        }

        return {
            from: reported.Username,
            messages: rows
                .filter((row) => row.PostedTime < reported.PostedTime || row === reported)
                .reverse()
                .map((row) => ({
                    id: row.Id,
                    from: row.Username,
                    text: row.Text,
                    time: row.PostedTime,
                    deleted: !!row.Deleted,
                    reported: row === reported
                }))
        };
    }

    async removeMessage(messageId, user) {
        try {
            await db.query(
                'UPDATE "Messages" SET "Deleted" = $1, "DeletedById" = $2 WHERE "Id" = $3',
                [new Date(), user.id, messageId]
            );
        } catch (err) {
            logger.error('Failed to remove message', err);
            throw new Error('Failed to remove message');
        }

        this.emit('messageDeleted', messageId, user);
    }

    async getMotdMessage() {
        let motd;

        try {
            motd = await db.query('SELECT * FROM "Motd" ORDER BY "PostedTime" DESC LIMIT 1');
            if (!motd || motd.length === 0) {
                return undefined;
            }

            motd = motd[0];
        } catch (err) {
            logger.error('Unable to fetch motd', err);
            throw new Error('Unable to fetch motd');
        }

        return {
            id: motd.Id,
            message: motd.Text,
            motdType: motd.Type
        };
    }

    async setMotdMessage(message, user) {
        await db.query(
            'INSERT INTO "Motd" ("PosterId", "Text", "Type", "PostedTime") VALUES ($1, $2, $3, $4)',
            [user.id, message.message, message.motdType, new Date()]
        );
    }

    mapRole(role) {
        switch (role) {
            case 'Bot':
                return 'bot';
            case 'Admin':
                return 'admin';
            case 'Supporter':
                return 'supporter';
            case 'Contributor':
                return 'contributor';
            case 'TournamentWinner':
                return 'winner';
            case 'PreviousTournamentWinner':
                return 'previouswinner';
        }
    }

    mapMessage(message, user) {
        const isPosterDisabled = !!message.PosterDisabled;
        const retMessage = {
            id: message.Id,
            message:
                !message.Deleted || (user && user.permissions.canModerateChat)
                    ? message.Text
                    : undefined,
            deleted: !!message.Deleted,
            time: message.PostedTime,
            user: {
                avatar: isPosterDisabled ? null : message.Avatar,
                username: isPosterDisabled ? 'Deleted user' : message.Poster,
                name: isPosterDisabled ? 'Deleted user' : message.Poster,
                role: isPosterDisabled ? undefined : this.mapRole(message.Role)
            }
        };

        if (user && user.permissions.canModerateChat) {
            retMessage.deletedBy = message.DeletedBy;
        }

        return retMessage;
    }
}

module.exports = MessageService;
