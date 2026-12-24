const moment = require('moment');
const crypto = require('crypto');
const EventEmitter = require('events');

const logger = require('../log');
const User = require('../models/User');
const db = require('../db');
const { expand } = require('../Array');
const { DefaultSettings } = require('../settings');

const UserSelect =
    'SELECT u.*, (SELECT b."Token" FROM "UserBackgrounds" b WHERE b."UserId" = u."Id") AS "BackgroundToken" ' +
    'FROM "Users" u';

// Backgrounds uploaded before UserBackgrounds were PNG files named in Settings_CustomBackground
function customBackgroundUrl(dbUser) {
    if (dbUser.BackgroundToken) {
        return `/api/backgrounds/${dbUser.BackgroundToken}`;
    }

    return dbUser.Settings_CustomBackground
        ? `/img/bgs/${dbUser.Settings_CustomBackground}.png`
        : null;
}

class UserService extends EventEmitter {
    constructor(configService) {
        super();

        this.configService = configService;
    }

    async doesUserExist(username) {
        let rows;

        try {
            rows = await db.query('SELECT 1 FROM "Users" WHERE Lower("Username") = Lower($1)', [
                username
            ]);
        } catch (err) {
            logger.error('Failed to lookup user', err);
            return null;
        }

        return rows && rows.length > 0;
    }

    async doesEmailExist(email) {
        let rows;

        try {
            rows = await db.query('SELECT 1 FROM "Users" WHERE Lower("Email") = Lower($1)', [
                email
            ]);
        } catch (err) {
            logger.error('Failed to lookup email', err);
            return null;
        }

        return rows && rows.length > 0;
    }

    async getUserByUsername(username, { throwOnError = false } = {}) {
        let rows;

        try {
            rows = await db.query(`${UserSelect} WHERE Lower(u."Username") = Lower($1)`, [
                username
            ]);
        } catch (err) {
            logger.error('Failed to lookup user', err);
            if (throwOnError) {
                throw err;
            }
            return null;
        }

        if (rows === null || rows.length === 0) {
            return null;
        }

        return this.getUserFromDbUser(rows[0]);
    }

    // throwOnError, for callers that must not take a failed lookup for a missing user or token
    async getFullUserByUsername(username, options = {}) {
        const user = await this.getUserByUsername(username, options);

        if (!user) {
            return user;
        }

        await this.populatedLinkedUserDetails(user, options);

        return new User(user);
    }

    async getUserByEmail(email) {
        let rows;

        try {
            rows = await db.query(`${UserSelect} WHERE Lower(u."Email") = Lower($1)`, [email]);
        } catch (err) {
            logger.error('Failed to lookup user', err);
            return null;
        }

        if (rows === null || rows.length === 0) {
            return null;
        }

        return this.getUserFromDbUser(rows[0]);
    }

    async getUserById(id) {
        let rows;

        try {
            rows = await db.query(`${UserSelect} WHERE u."Id" = $1`, [id]);
        } catch (err) {
            logger.error('Failed to lookup user', err);
            return null;
        }

        if (rows === null || rows.length === 0) {
            return null;
        }

        const user = this.getUserFromDbUser(rows[0]);

        if (!user) {
            return user;
        }

        await this.populatedLinkedUserDetails(user);

        return new User(user);
    }

    async getPossiblyLinkedAccounts(user) {
        let users = [];
        try {
            const query =
                'SELECT DISTINCT u."Username" FROM "RefreshToken" rt ' +
                'JOIN "RefreshToken" rt2 ON rt."Ip" = rt2."Ip" ' +
                'JOIN "Users" u ON u."Id" = rt2."UserId" ' +
                'WHERE rt."UserId" = $1 and rt2."UserId" != $1';
            users = await db.query(query, [user.id]);
        } catch (err) {
            logger.error('Error finding related ips', err, user.username);
        }

        return users.map((u) => ({ username: u.Username }));
    }

    async addUser(user) {
        const ret = await db.query(
            'INSERT INTO "Users" ' +
                '("Username", "Password", "Email", "Registered", "RegisterIp", "Settings_Avatar", "Verified", "ActivationToken", "ActivationTokenExpiry", "TermsVersion", "TermsAcceptedAt") VALUES ' +
                '($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING "Id"',
            [
                user.username,
                user.password,
                user.email,
                user.registered,
                user.registerIp,
                user.avatar,
                user.verified,
                user.activationToken,
                user.activationTokenExpiry,
                user.termsVersion || null,
                user.termsVersion ? user.registered : null
            ]
        );

        user.id = ret[0].Id;

        return user;
    }

    // Roles are only changed when permissions is passed, and must then be the complete set.
    // The patreon token and custom background are deliberately not saved here, so a stale copy can't overwrite what
    // setPatreonToken or the background endpoints wrote since
    async update(user, permissions) {
        const query =
            'UPDATE "Users" SET "Username" = $1, "Email" = $2, "Verified" = $3, "Disabled" = $4, "Settings_Avatar" = $5, ' +
            '"Settings_CardSize" = $6, "Settings_Background" = $7, "Settings_OrderAbilities" = $8, "Settings_ConfirmOneClick" = $9, "Settings_UseHalfSizedCards" = $10, ' +
            '"Settings_ShowAccolades" = $11, "Settings_EmailUpdates" = COALESCE($12, "Settings_EmailUpdates"), ' +
            '"Settings_Hud" = COALESCE($14, "Settings_Hud") WHERE "Id" = $13';

        try {
            await db.transaction(async (client) => {
                await db.queryTran(client, query, [
                    user.username,
                    user.email,
                    user.verified,
                    user.disabled,
                    user.settings.avatar,
                    user.settings.cardSize,
                    user.settings.background,
                    user.settings.optionSettings.orderForcedAbilities,
                    user.settings.optionSettings.confirmOneClick,
                    user.settings.optionSettings.useHalfSizedCards,
                    user.settings.optionSettings.showAccolades !== undefined
                        ? user.settings.optionSettings.showAccolades
                        : true,
                    // Left as it is unless given, so a profile saved from a page loaded before the player
                    // unsubscribed doesn't turn their emails back on
                    typeof user.settings.optionSettings.emailUpdates === 'boolean'
                        ? user.settings.optionSettings.emailUpdates
                        : null,
                    user.id,
                    user.settings.hud ? JSON.stringify(user.settings.hud) : null
                ]);

                if (user.challonge) {
                    await db.queryTran(
                        client,
                        'INSERT INTO "ChallongeSettings" ("ApiKey", "SubDomain", "UserId") VALUES ($1, $2, $3) ' +
                            'ON CONFLICT ("UserId") DO UPDATE SET "ApiKey" = $1, "SubDomain" = $2',
                        [user.challonge.key, user.challonge.subdomain, user.id]
                    );
                }

                if (user.password && user.password !== '') {
                    await db.queryTran(
                        client,
                        'UPDATE "Users" SET "Password" = $1 WHERE "Id" = $2',
                        [user.password, user.id]
                    );
                }

                if (permissions) {
                    await this.syncRoles(client, user.id, permissions);
                }
            });
        } catch (err) {
            logger.error('Failed to update user', err);

            throw new Error('Failed to update user');
        }
    }

    // Replaces any background from before UserBackgrounds, whose file the caller removes
    async setCustomBackground(user, { contentType, image }) {
        const token = crypto.randomBytes(16).toString('hex');

        await db.transaction(async (client) => {
            await db.queryTran(
                client,
                'INSERT INTO "UserBackgrounds" ("UserId", "Token", "ContentType", "Image") VALUES ($1, $2, $3, $4) ' +
                    'ON CONFLICT ("UserId") DO UPDATE SET "Token" = EXCLUDED."Token", ' +
                    '"ContentType" = EXCLUDED."ContentType", "Image" = EXCLUDED."Image", "UpdatedAt" = now()',
                [user.id, token, contentType, image]
            );
            await db.queryTran(
                client,
                'UPDATE "Users" SET "Settings_CustomBackground" = NULL WHERE "Id" = $1',
                [user.id]
            );
        });

        return token;
    }

    async removeCustomBackground(user) {
        await db.transaction(async (client) => {
            await db.queryTran(client, 'DELETE FROM "UserBackgrounds" WHERE "UserId" = $1', [
                user.id
            ]);
            await db.queryTran(
                client,
                'UPDATE "Users" SET "Settings_CustomBackground" = NULL, ' +
                    `"Settings_Background" = CASE WHEN "Settings_Background" = 'custom' THEN $2 ELSE "Settings_Background" END ` +
                    'WHERE "Id" = $1',
                [user.id, DefaultSettings.background]
            );
        });
    }

    async getCustomBackground(token) {
        const rows = await db.query(
            'SELECT "ContentType", "Image" FROM "UserBackgrounds" WHERE "Token" = $1',
            [token]
        );

        return rows[0] && { contentType: rows[0].ContentType, image: rows[0].Image };
    }

    async setPatreonToken(userId, patreon) {
        await db.query('UPDATE "Users" SET "PatreonToken" = $1 WHERE "Id" = $2', [
            patreon ? JSON.stringify(patreon) : null,
            userId
        ]);
    }

    async syncRoles(client, userId, permissions) {
        const existingPermissions = this.mapPermissions(
            await db.queryTran(
                client,
                'SELECT r."Name" FROM "UserRoles" ur JOIN "Roles" r ON r."Id" = ur."RoleId" WHERE ur."UserId" = $1',
                [userId]
            )
        );

        const existing = Object.keys(existingPermissions).filter(
            (permission) => existingPermissions[permission]
        );
        const newPerms = Object.keys(permissions || {}).filter(
            (permission) => permissions[permission]
        );

        const toRemove = existing.filter((x) => !newPerms.includes(x));
        const toAdd = newPerms.filter((x) => !existing.includes(x));

        if (toAdd.length > 0) {
            await db.queryTran(
                client,
                `INSERT INTO "UserRoles" ("UserId", "RoleId") VALUES ${expand(toAdd.length, 2)}`,
                toAdd.flatMap((permission) => [userId, this.permissionToRole(permission)])
            );
        }

        if (toRemove.length > 0) {
            const deleteStr = toRemove.map((perm) => this.permissionToRole(perm)).join(', ');

            await db.queryTran(
                client,
                `DELETE FROM "UserRoles" WHERE "UserId" = $1 AND "RoleId" IN (${deleteStr})`,
                [userId]
            );
        }

        if (toAdd.includes('isBot') || toRemove.includes('isBot')) {
            await db.queryTran(
                client,
                'UPDATE "Games" g SET "HasBot" = EXISTS (SELECT 1 FROM "GamePlayers" gp ' +
                    'JOIN "UserRoles" ur ON ur."UserId" = gp."PlayerId" JOIN "Roles" r ON r."Id" = ur."RoleId" ' +
                    `WHERE gp."GameId" = g."Id" AND r."Name" = 'Bot') ` +
                    'WHERE g."Id" IN (SELECT "GameId" FROM "GamePlayers" WHERE "PlayerId" = $1)',
                [userId]
            );
        }
    }

    async addBlocklistEntry(user, entry) {
        try {
            await db.query('INSERT INTO "BlockList" ("UserId", "Entry") VALUES ($1, $2)', [
                user.id,
                entry
            ]);
        } catch (err) {
            logger.warn('Failed to add blocklist entry', err);

            throw new Error('Error adding blocklist entry');
        }
    }

    async deleteBlocklistEntry(user, entry) {
        try {
            await db.query('DELETE FROM "BlockList" WHERE "UserId" = $1 AND "Entry" = $2', [
                user.id,
                entry
            ]);
        } catch (err) {
            logger.warn('Failed to remove blocklist entry', err);

            throw new Error('Error removing blocklist entry');
        }
    }

    // Blocks are stored by name, so they follow a player to their new one
    async moveBlocklistEntries(oldUsername, newUsername) {
        await db.query('UPDATE "BlockList" SET "Entry" = lower($2) WHERE "Entry" = lower($1)', [
            oldUsername,
            newUsername
        ]);
        this.emit('onUserRenamed', { oldUsername, newUsername, forced: false });
    }

    async forceRename(username, newUsername) {
        const result = await db.transaction(async (client) => {
            const users = await db.queryTran(
                client,
                'SELECT "Id", "Username" FROM "Users" WHERE lower("Username") = ANY($1)',
                [[username.toLowerCase(), newUsername.toLowerCase()]]
            );
            const user = users.find((row) => row.Username.toLowerCase() === username.toLowerCase());
            if (!user) {
                return { error: 'User not found' };
            }

            if (users.some((row) => row.Id !== user.Id)) {
                return { error: 'An account with that name already exists, please choose another' };
            }

            if (user.Username === newUsername) {
                return { error: 'That is already their username' };
            }

            await db.queryTran(client, 'UPDATE "Users" SET "Username" = $2 WHERE "Id" = $1', [
                user.Id,
                newUsername
            ]);
            await db.queryTran(
                client,
                'UPDATE "BlockList" SET "Entry" = lower($2) WHERE "Entry" = lower($1)',
                [user.Username, newUsername]
            );
            await db.queryTran(client, 'DELETE FROM "RefreshToken" WHERE "UserId" = $1', [user.Id]);

            return { oldUsername: user.Username, username: newUsername };
        });

        if (result.username) {
            this.emit('onUserRenamed', {
                oldUsername: result.oldUsername,
                newUsername: result.username,
                forced: true
            });
        }

        return result;
    }

    async acceptTerms(userId, termsVersion, now = new Date()) {
        await db.query(
            'UPDATE "Users" SET "TermsVersion" = $2, "TermsAcceptedAt" = $3 WHERE "Id" = $1',
            [userId, termsVersion, now]
        );
    }

    async getChatBans(userIds) {
        const rows = await db.query('SELECT "Id", "ChatBanned" FROM "Users" WHERE "Id" = ANY($1)', [
            userIds
        ]);

        return new Map(rows.map((row) => [row.Id, row.ChatBanned]));
    }

    async setChatBanned(username, chatBanned) {
        const rows = await db.query(
            'UPDATE "Users" SET "ChatBanned" = $2 WHERE lower("Username") = lower($1) RETURNING "Username"',
            [username, chatBanned]
        );
        if (rows.length === 0) {
            return false;
        }

        this.emit('onChatBanChanged', { username: rows[0].Username, chatBanned });

        return true;
    }

    async setResetToken(user, token, tokenExpiration) {
        try {
            await db.query(
                'UPDATE "Users" SET "ResetToken" = $1, "TokenExpires" = $2 WHERE "Id" = $3',
                [token, tokenExpiration, user.id]
            );
        } catch (err) {
            logger.error('Failed to set reset token', err);

            throw new Error('Error setting reset token');
        }
    }

    async clearResetToken(user) {
        try {
            await db.query(
                'UPDATE "Users" SET "ResetToken" = NULL, "TokenExpires" = NULL WHERE "Id" = $1',
                [user.id]
            );
        } catch (err) {
            logger.error('Failed to clear reset token', err);

            throw new Error('Error clearing reset token');
        }
    }

    setPassword(user, password) {
        try {
            return db.query('UPDATE "Users" SET "Password" = $1 WHERE "Id" = $2', [
                password,
                user.id
            ]);
        } catch (err) {
            logger.error('Failed to update user password', err);

            throw new Error('failed to update user password');
        }
    }

    async activateUser(user) {
        try {
            await db.query(
                'UPDATE "Users" SET "ActivationToken" = NULL, "ActivationTokenExpiry" = NULL, "Verified" = true WHERE "Id" = $1',
                [user.id]
            );
        } catch (err) {
            logger.error('Failed to activate user', err);

            throw new Error('Error activating user');
        }
    }

    async clearUserSessions(username) {
        const user = await this.getFullUserByUsername(username);

        if (!user) {
            throw 'User not found';
        }

        try {
            await db.query('DELETE FROM "RefreshToken" WHERE "UserId" = $1', [user.id]);
        } catch (err) {
            logger.error('Failed to clear user sessions', err);

            return false;
        }

        return true;
    }

    async addRefreshToken(user, token, ip) {
        const expiration = moment().utc().add(1, 'months');
        const hmac = crypto.createHmac(
            'sha512',
            this.configService.getValueForSection('lobby', 'hmacSecret')
        );

        const tokenId = crypto.randomUUID();

        const encodedToken = hmac.update(`REFRESH ${user.username} ${tokenId}`).digest('hex');
        const res = await db.query(
            'INSERT INTO "RefreshToken" ("UserId", "Token", "TokenId", "Expiry", "Ip", "LastUsed") VALUES ($1, $2, $3, $4, $5, $6) RETURNING "Id"',
            [user.id, encodedToken, tokenId, expiration, ip, new Date()]
        );

        return {
            id: res[0].Id,
            username: user.username,
            token: encodedToken
        };
    }

    verifyRefreshToken(username, refreshToken, suppliedToken) {
        const hmac = crypto.createHmac(
            'sha512',
            this.configService.getValueForSection('lobby', 'hmacSecret')
        );
        const encodedToken = hmac
            .update(`REFRESH ${username} ${refreshToken.tokenId}`)
            .digest('hex');

        if (encodedToken !== refreshToken.token) {
            return false;
        }

        const supplied = Buffer.from(typeof suppliedToken === 'string' ? suppliedToken : '');
        const stored = Buffer.from(encodedToken);
        if (supplied.length !== stored.length || !crypto.timingSafeEqual(supplied, stored)) {
            return false;
        }

        if (!refreshToken.expiry || moment.utc(refreshToken.expiry).isBefore(moment.utc())) {
            return false;
        }

        return true;
    }

    async updateRefreshTokenUsage(tokenId, ip) {
        try {
            await db.query(
                'UPDATE "RefreshToken" SET "Ip" = $1, "LastUsed" = $2 WHERE "TokenId" = $3',
                [ip, new Date(), tokenId]
            );
        } catch (err) {
            logger.error('Error saving token usage', err);
        }
    }

    async getRefreshTokenById(userId, tokenId) {
        let tokens;

        try {
            tokens = await db.query(
                'SELECT * FROM "RefreshToken" WHERE "Id" = $1 AND "UserId" = $2',
                [tokenId, userId]
            );
        } catch (err) {
            logger.error('Failed to get refresh token by id');
        }

        if (!tokens || tokens.length === 0) {
            return undefined;
        }

        const token = tokens[0];

        return {
            id: token.Id,
            tokenId: token.TokenId,
            expiry: token.Expiry,
            lastUsed: token.LastUsed,
            ip: token.Ip
        };
    }

    async removeRefreshToken(userId, tokenId) {
        try {
            await db.query('DELETE FROM "RefreshToken" WHERE "Id" = $1 AND "UserId" = $2', [
                tokenId,
                userId
            ]);
        } catch (err) {
            logger.error('Failed to remove refresh token');
        }
    }

    async setSupporterStatus(userId, isSupporter) {
        const supporterRoles = await db.query(
            'SELECT 1 FROM "UserRoles" ur JOIN "Roles" r ON r."Id" = ur."RoleId" WHERE "UserId" = $1 AND r."Name" = \'Supporter\'',
            [userId]
        );
        const isExistingSupporter = supporterRoles && supporterRoles.length > 0;

        if (isExistingSupporter && !isSupporter) {
            try {
                await db.query(
                    'DELETE FROM "UserRoles" ur USING "Roles" r WHERE r."Id" = ur."RoleId" AND "UserId" = $1 AND r."Name" = ' +
                        "'Supporter'",
                    [userId]
                );
            } catch (err) {
                logger.error('Failed to remove supporter status', err);

                throw new Error('Failed to remove supporter status');
            }
        } else if (!isExistingSupporter && isSupporter) {
            try {
                await db.query(
                    'INSERT INTO "UserRoles" ("UserId", "RoleId") VALUES ($1, (SELECT "Id" FROM "Roles" WHERE "Name" = \'Supporter\'))',
                    [userId]
                );
            } catch (err) {
                logger.error('Failed to add supporter status', err);

                throw new Error('Failed to add supporter status');
            }
        }
    }

    async cleanupRefreshTokens() {
        await db.query('DELETE FROM "RefreshToken" WHERE "Expiry" < current_date');
    }

    async anonymizeUser(user, options = {}) {
        const client = await db.startTransaction();
        const anonymizedUsername = options.username || `deleted-user-${user.id}`;
        const anonymizedEmail = options.email || `deleted-user-${user.id}@example.invalid`;

        try {
            await db.queryTran(
                client,
                'UPDATE "Users" SET "Username" = $1, "Email" = $2, "Password" = NULL, "Verified" = false, "Disabled" = true, "Settings_Avatar" = NULL, "Settings_CustomBackground" = NULL, "PatreonToken" = NULL, "ResetToken" = NULL, "TokenExpires" = NULL, "ActivationToken" = NULL, "ActivationTokenExpiry" = NULL, "RegisterIp" = NULL WHERE "Id" = $3',
                [anonymizedUsername, anonymizedEmail, user.id]
            );

            await db.queryTran(client, 'DELETE FROM "UserRoles" WHERE "UserId" = $1', [user.id]);
            await db.queryTran(client, 'DELETE FROM "RefreshToken" WHERE "UserId" = $1', [user.id]);
            await db.queryTran(client, 'DELETE FROM "BlockList" WHERE "UserId" = $1', [user.id]);
            await db.queryTran(client, 'DELETE FROM "UserBackgrounds" WHERE "UserId" = $1', [
                user.id
            ]);
            await db.queryTran(client, 'DELETE FROM "ChallongeSettings" WHERE "UserId" = $1', [
                user.id
            ]);

            await db.queryTran(client, 'COMMIT');
            await client.release();
        } catch (err) {
            logger.error('Failed to anonymize user', err);
            await db.queryTran(client, 'ROLLBACK');
            await client.release();
            throw new Error('Failed to anonymize user');
        }

        return { username: anonymizedUsername, email: anonymizedEmail };
    }

    async populatedLinkedUserDetails(user, { throwOnError = false } = {}) {
        let tokens;
        try {
            tokens = await db.query('SELECT * FROM "RefreshToken" WHERE "UserId" = $1', [user.id]);
        } catch (err) {
            logger.error('Failed to lookup tokens for user', err);
            if (throwOnError) {
                throw err;
            }
        }

        if (tokens) {
            user.tokens = this.mapTokens(tokens);
        } else {
            user.tokens = [];
        }

        let blockList;
        try {
            blockList = await db.query('SELECT * FROM "BlockList" WHERE "UserId" = $1', [user.id]);
        } catch (err) {
            logger.error('Failed to lookup blocklist for user', err);
        }

        if (blockList) {
            user.blockList = blockList.map((bl) => bl.Entry);
        } else {
            user.blockList = [];
        }

        let permissions;
        try {
            permissions = await db.query(
                'SELECT r."Name" FROM "UserRoles" ur JOIN "Roles" r ON r."Id" = ur."RoleId" WHERE ur."UserId" = $1',
                [user.id]
            );
        } catch (err) {
            logger.error('Failed to lookup permissions for user', err);
        }

        if (permissions) {
            user.permissions = this.mapPermissions(permissions);
        } else {
            user.permissions = {};
        }

        let challonge;
        try {
            challonge = await db.query('SELECT * FROM "ChallongeSettings" WHERE "UserId" = $1', [
                user.id
            ]);
        } catch (err) {
            logger.error('Failed to lookup permissions for user', err);
        }

        if (challonge && challonge.length > 0) {
            user.challonge = { key: challonge[0].ApiKey, subdomain: challonge[0].SubDomain };
        } else {
            user.challonge = { key: '', subdomain: '' };
        }
    }

    getUserFromDbUser(dbUser) {
        const user = {
            id: dbUser.Id,
            password: dbUser.Password,
            registered: dbUser.Registered,
            username: dbUser.Username,
            email: dbUser.Email,
            emailHash: dbUser.EmailHash,
            settings: {
                avatar: dbUser.Settings_Avatar,
                background: dbUser.Settings_Background,
                cardSize: dbUser.Settings_CardSize,
                customBackground: dbUser.Settings_CustomBackground,
                customBackgroundUrl: customBackgroundUrl(dbUser),
                hud: dbUser.Settings_Hud || undefined,
                optionSettings: {
                    orderForcedAbilities: dbUser.Settings_OrderAbilities,
                    confirmOneClick: dbUser.Settings_ConfirmOneClick,
                    useHalfSizedCards: dbUser.Settings_UseHalfSizedCards,
                    showAccolades:
                        dbUser.Settings_ShowAccolades !== undefined
                            ? dbUser.Settings_ShowAccolades
                            : true,
                    emailUpdates: dbUser.Settings_EmailUpdates !== false
                }
            },
            verified: dbUser.Verified,
            disabled: dbUser.Disabled,
            chatBanned: !!dbUser.ChatBanned,
            termsVersion: dbUser.TermsVersion,
            patreon: dbUser.PatreonToken && JSON.parse(dbUser.PatreonToken),
            resetToken: dbUser.ResetToken,
            tokenExpires: dbUser.TokenExpires,
            activationToken: dbUser.ActivationToken,
            activationTokenExpiry: dbUser.ActivationTokenExpiry,
            registerIp: dbUser.RegisterIp
        };

        return user;
    }

    mapTokens(dbTokens) {
        return dbTokens.map((token) => ({
            id: token.Id,
            token: token.Token,
            expiry: token.Expiry,
            ip: token.Ip,
            tokenId: token.TokenId,
            lastUsed: token.LastUsed
        }));
    }

    permissionToRole(permission) {
        switch (permission) {
            case 'canManageUsers':
                return 1; //'UserManager';
            case 'canManageBanlist':
                return 2; // 'BanListManager';
            case 'canEditNews':
                return 3; //'NewsManager';
            case 'canManageGames':
                return 4; // 'GameManager';
            case 'canManageMotd':
                return 5; // 'MotdManager';
            case 'canManagePermissions':
                return 6; // 'PermissionsManager';
            case 'canManageNodes':
                return 7; // 'NodeManager';
            case 'canModerateChat':
                return 8; // 'ChatManager';
            case 'canVerifyDecks':
                return 9; // 'DeckVerifier';
            case 'isAdmin':
                return 10; // 'Admin';
            case 'isSupporter':
                return 11; // 'Supporter';
            case 'isContributor':
                return 12; // 'Contributor';
            case 'canManageTournaments':
                return 13; // 'TournamentManager'
            case 'isWinner':
                return 14; // 'TournamentWinner'
            case 'isPreviousWinner':
                return 15; // 'TournamentPreviousWinner'
            case 'keepsSupporterWithNoPatreon':
                return 16; // 'KeepSupporterStatus'
            case 'canManageBanners':
                return 17; // 'BannerManager'
            case 'isBot':
                return 18; // 'Bot'
        }
    }

    mapPermissions(permissions) {
        const ret = {
            canEditNews: false,
            canManageUsers: false,
            canManagePermissions: false,
            canManageGames: false,
            canManageNodes: false,
            canModerateChat: false,
            canVerifyDecks: false,
            canManageBanlist: false,
            canManageMotd: false,
            canManageTournaments: false,
            canManageBanners: false,
            isAdmin: false,
            isBot: false,
            isContributor: false,
            isSupporter: false,
            isWinner: false,
            isPreviousWinner: false,
            keepsSupporterWithNoPatreon: false
        };

        for (const permission of permissions) {
            switch (permission.Name) {
                case 'NewsManager':
                    ret.canEditNews = true;
                    break;
                case 'UserManager':
                    ret.canManageUsers = true;
                    break;
                case 'PermissionsManager':
                    ret.canManagePermissions = true;
                    break;
                case 'GameManager':
                    ret.canManageGames = true;
                    break;
                case 'NodeManager':
                    ret.canManageNodes = true;
                    break;
                case 'ChatManager':
                    ret.canModerateChat = true;
                    break;
                case 'DeckVerifier':
                    ret.canVerifyDecks = true;
                    break;
                case 'BanListManager':
                    ret.canManageBanlist = true;
                    break;
                case 'MotdManager':
                    ret.canManageMotd = true;
                    break;
                case 'Admin':
                    ret.isAdmin = true;
                    break;
                case 'Supporter':
                    ret.isSupporter = true;
                    break;
                case 'Contributor':
                    ret.isContributor = true;
                    break;
                case 'TournamentManager':
                    ret.canManageTournaments = true;
                    break;
                case 'TournamentWinner':
                    ret.isWinner = true;
                    break;
                case 'PreviousTournamentWinner':
                    ret.isPreviousWinner = true;
                    break;
                case 'KeepSupporterStatus':
                    ret.keepsSupporterWithNoPatreon = true;
                    break;
                case 'BannerManager':
                    ret.canManageBanners = true;
                    break;
                case 'Bot':
                    ret.isBot = true;
                    break;
            }
        }

        return ret;
    }
}

module.exports = UserService;
