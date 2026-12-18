const passport = require('passport');

const ConfigService = require('../services/ConfigService');
const EmailService = require('../services/EmailService');
const ServiceFactory = require('../services/ServiceFactory');
const UserService = require('../services/UserService');
const { ReportStatuses, parseResolution, parseWarning } = require('../reports');
const { validateUserName } = require('../usernames');
const logger = require('../log');
const { wrapAsync } = require('../util');

const IdPattern = /^\d{1,9}$/;
const PageSize = 25;

const authenticate = passport.authenticate('jwt', { session: false });

function requireModerator(req, res, next) {
    if (!req.user.permissions?.canModerateChat) {
        return res.status(403).send({ success: false, message: 'Forbidden' });
    }

    next();
}

function requireModeratorOrUserManager(req, res, next) {
    if (!req.user.permissions?.canModerateChat && !req.user.permissions?.canManageUsers) {
        return res.status(403).send({ success: false, message: 'Forbidden' });
    }

    next();
}

const isStaff = (permissions = {}) =>
    Object.entries(permissions).some(
        ([permission, granted]) =>
            granted && (permission.startsWith('can') || permission === 'isAdmin')
    );

function canRename(moderator, target) {
    if (target.permissions?.isAdmin) {
        return !!moderator.permissions?.isAdmin;
    }

    return !isStaff(target.permissions) || !!moderator.permissions?.canManageUsers;
}

function requireReportId(req, res, next) {
    if (!IdPattern.test(req.params.id)) {
        return res.status(404).send({ success: false, message: 'Report not found' });
    }

    next();
}

module.exports.init = function (server, options = {}) {
    const reportService = options.reportService || ServiceFactory.reportService();
    const messageService = options.messageService || ServiceFactory.messageService();
    // The lobby listens to this one for chat bans, so it must be the one it was given
    const userService = options.userService || new UserService(options.configService);
    const configService = options.configService || new ConfigService();
    const emailService = options.emailService || new EmailService(configService);

    // The report is already closed by now, so a failure is reported back rather than thrown
    async function removeReportedMessage(report, moderator) {
        if (report.source !== 'lobby') {
            return {};
        }

        try {
            await messageService.removeMessage(Number(report.reference), moderator);
            return { report: await reportService.getReport(report.id) };
        } catch (err) {
            logger.error('Failed to remove a reported lobby message', err);
            return { report, messageNotRemoved: true };
        }
    }

    server.get(
        '/api/reports',
        authenticate,
        requireModerator,
        wrapAsync(async (req, res) => {
            const status = ReportStatuses.includes(req.query.status) ? req.query.status : 'open';
            const page = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1));
            const { reports, total } = await reportService.listReports(status, {
                limit: PageSize,
                offset: (page - 1) * PageSize
            });

            res.send({ success: true, reports, total, page, pageSize: PageSize });
        })
    );

    server.get(
        '/api/reports/:id',
        authenticate,
        requireModerator,
        requireReportId,
        wrapAsync(async (req, res) => {
            const report = await reportService.getReport(req.params.id);
            if (!report) {
                return res.status(404).send({ success: false, message: 'Report not found' });
            }

            res.send({ success: true, report });
        })
    );

    server.patch(
        '/api/reports/:id',
        authenticate,
        requireModerator,
        requireReportId,
        wrapAsync(async (req, res) => {
            const { resolution, error } = parseResolution(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            const result = await reportService.resolveReport(req.params.id, resolution, req.user);
            if (!result) {
                return res.status(404).send({ success: false, message: 'Report not found' });
            }
            if (result.error) {
                return res.status(409).send({
                    success: false,
                    message:
                        result.error === 'changed'
                            ? 'Another moderator has already dealt with this report'
                            : 'The same player has an open report about this already, so this one cannot be reopened'
                });
            }

            const removal =
                req.body.deleteMessage === true && resolution.status === 'actioned'
                    ? await removeReportedMessage(result.report, req.user)
                    : {};

            res.send({ success: true, report: result.report, ...removal });
        })
    );

    server.post(
        '/api/reports/:id/warn',
        authenticate,
        requireModerator,
        requireReportId,
        wrapAsync(async (req, res) => {
            const { warning, error } = parseWarning(req.body);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            const result = await reportService.warnFromReport(req.params.id, warning, req.user);
            if (!result) {
                return res.status(404).send({ success: false, message: 'Report not found' });
            }
            if (result.error) {
                return res.status(409).send({
                    success: false,
                    message:
                        result.error === 'alreadywarned'
                            ? 'The player has already been warned about this report'
                            : 'This report has already been closed, reopen it to warn the player'
                });
            }

            logger.info(`${req.user.username} warned ${result.report.reportedUser}`);

            const removal =
                req.body.deleteMessage === true
                    ? await removeReportedMessage(result.report, req.user)
                    : {};

            res.send({ success: true, report: result.report, ...removal });
        })
    );

    server.get(
        '/api/warnings/pending',
        authenticate,
        wrapAsync(async (req, res) => {
            res.send({
                success: true,
                warning: (await reportService.getPendingWarning(req.user.id)) ?? null
            });
        })
    );

    server.post(
        '/api/warnings/:id/acknowledge',
        authenticate,
        wrapAsync(async (req, res) => {
            if (!IdPattern.test(req.params.id)) {
                return res.status(404).send({ success: false, message: 'Warning not found' });
            }

            await reportService.acknowledgeWarning(req.params.id, req.user.id);

            res.send({ success: true });
        })
    );

    server.put(
        '/api/reports/users/:username/chatban',
        authenticate,
        requireModerator,
        wrapAsync(async (req, res) => {
            if (typeof req.body.chatBanned !== 'boolean') {
                return res
                    .status(400)
                    .send({ success: false, message: 'Say whether the user is banned from chat' });
            }

            if (!(await userService.setChatBanned(req.params.username, req.body.chatBanned))) {
                return res.status(404).send({ success: false, message: 'User not found' });
            }

            res.send({ success: true, chatBanned: req.body.chatBanned });
        })
    );

    server.put(
        '/api/reports/users/:username/rename',
        authenticate,
        requireModeratorOrUserManager,
        wrapAsync(async (req, res) => {
            const newUsername = req.body.username;
            const error = validateUserName(newUsername);
            if (error) {
                return res.status(400).send({ success: false, message: error });
            }

            const target = await userService.getFullUserByUsername(req.params.username);
            if (!target) {
                return res.status(404).send({ success: false, message: 'User not found' });
            }
            if (!canRename(req.user, target)) {
                return res.status(403).send({
                    success: false,
                    message: 'Only a user manager can rename a member of staff'
                });
            }

            const result = await userService.forceRename(req.params.username, newUsername);
            if (result.error) {
                return res
                    .status(result.error === 'User not found' ? 404 : 400)
                    .send({ success: false, message: result.error });
            }

            logger.info(`${req.user.username} renamed ${result.oldUsername} to ${result.username}`);

            res.send({ success: true, username: result.username });

            if (!target.email) {
                return;
            }

            const appName = configService.getValueForSection('lobby', 'appName');
            try {
                await emailService.sendEmail(
                    target.email,
                    `${appName} - Your username has changed`,
                    `Hi,\n\nA moderator on ${appName} has changed your username from ${result.oldUsername} to ${result.username}, as the old one broke the terms of use. Please log in with your new username.\n\n` +
                        'Kind regards,\n\n' +
                        `${appName} team`
                );
            } catch (err) {
                logger.error('Failed to email a renamed user', err);
            }
        })
    );
};

module.exports.canRename = canRename;
