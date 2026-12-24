const bcrypt = require('bcrypt');
const passport = require('passport');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const moment = require('moment');
const EmailService = require('../services/EmailService');
const fs = require('fs');
const { createCanvas, loadImage } = require('canvas');

const logger = require('../log.js');
const { wrapAsync } = require('../util.js');
const UserService = require('../services/UserService');
const { validateUserName } = require('../usernames');
const { CurrentTermsVersion } = require('../terms');
const ConfigService = require('../services/ConfigService');
const BanlistService = require('../services/BanlistService');
const PatreonService = require('../services/PatreonService');
const util = require('../util.js');
const FailureLimiter = require('../FailureLimiter.js');
const { sanitizeHud } = require('../hudSettings.js');
const { buildPngPath, removePng, sanitizePathSegment } = require('../imageFiles.js');
const {
    accountTokenLimiter,
    lookupLimiter,
    refreshLimiter,
    registerLimiter
} = require('../rateLimits.js');

const configService = new ConfigService();
const loginLimiter = new FailureLimiter(10, 15 * 60 * 1000);
// Stops a password being guessed for a single account from many addresses
const loginUserLimiter = new FailureLimiter(10, 15 * 60 * 1000);
const emailService = new EmailService(configService);
let userService;
let banlistService;
let patreonService;

const appName = configService.getValueForSection('lobby', 'appName');

function verifyPassword(password, dbPassword) {
    return new Promise((resolve, reject) => {
        bcrypt.compare(password, dbPassword, function (err, valid) {
            if (err) {
                return reject(err);
            }

            return resolve(valid);
        });
    });
}

function getRequestIp(req) {
    // req.ip honours the 'trust proxy' setting, so never read forwarding headers directly
    return req.ip || req.socket?.remoteAddress;
}

let dummyPasswordHash;
function getDummyPasswordHash() {
    if (!dummyPasswordHash) {
        dummyPasswordHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);
    }

    return dummyPasswordHash;
}

function getPublicUrl() {
    return (configService.getValueForSection('lobby', 'publicUrl') || '').replace(/\/+$/, '');
}

function isValidImage(base64Image) {
    const buffer = Buffer.from(base64Image, 'base64');

    return buffer.toString('hex', 0, 4) === '89504e47' || buffer.toString('hex', 0, 2) === 'ffd8';
}

function validateEmail(email) {
    if (!email) {
        return 'You must specify an email address';
    }

    if (
        !email.match(
            /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
        )
    ) {
        return 'Please enter a valid email address';
    }

    return undefined;
}

function validatePassword(password) {
    if (!password) {
        return 'You must specify a password';
    }

    if (password.length < 6) {
        return 'Password must be at least 6 characters';
    }

    return undefined;
}

async function getRandomAvatar(user) {
    const stringToHash = crypto.randomBytes(32).toString('hex');
    const md5Hash = crypto.createHash('md5').update(stringToHash).digest('hex');
    const avatar = await util.httpRequest(
        `https://www.gravatar.com/avatar/${md5Hash}?d=identicon&s=24`,
        { encoding: null, allowedHosts: ['www.gravatar.com'] }
    );

    if (!fs.existsSync('public/img/avatar')) {
        fs.mkdirSync('public/img/avatar/');
    }

    await fs.promises.writeFile(buildPngPath('public/img/avatar', user.username), avatar);
}

async function processImage(image, width, height) {
    const img = await loadImage(Buffer.from(image, 'base64'));
    const canvas = createCanvas(width, height);
    const drawWidth = (img.width * height) / img.height;
    canvas.getContext('2d').drawImage(img, (width - drawWidth) / 2, 0, drawWidth, height);

    return canvas.toBuffer('image/png');
}

async function processAvatar(newUser, user) {
    const hash = crypto.randomBytes(16).toString('hex');

    removePng('public/img/avatar', user.settings.avatar);

    const fileName = `${sanitizePathSegment(user.username)}-${hash}`;
    try {
        const png = await processImage(newUser.avatar, 24, 24);
        await fs.promises.writeFile(buildPngPath('public/img/avatar', fileName), png);
    } catch (err) {
        logger.error(err);
        return null;
    }

    return fileName;
}

module.exports.init = function (server, options) {
    userService = options.userService || new UserService(options.configService);
    banlistService = new BanlistService(options.db, configService);
    patreonService = new PatreonService(
        configService.getValueForSection('lobby', 'patreonClientId'),
        configService.getValueForSection('lobby', 'patreonSecret'),
        userService,
        configService.getValueForSection('lobby', 'patreonCallbackUrl')
    );

    // The client id is public, serve it from config so the client always matches the server's Patreon client
    server.get('/api/account/patreon-config', (req, res) => {
        res.send({
            success: true,
            callbackUrl: configService.getValueForSection('lobby', 'patreonCallbackUrl'),
            clientId: configService.getValueForSection('lobby', 'patreonClientId')
        });
    });

    server.post(
        '/api/account/register',
        registerLimiter,
        wrapAsync(async (req, res) => {
            let message = validateUserName(req.body.username);
            if (message) {
                return res.send({ success: false, message: message });
            }

            message = validateEmail(req.body.email);
            if (message) {
                return res.send({ success: false, message: message });
            }

            message = validatePassword(req.body.password);
            if (message) {
                return res.send({ success: false, message: message });
            }

            let user = await userService.doesEmailExist(req.body.email);
            if (user) {
                return res.send({
                    success: false,
                    message: 'An account with that email already exists, please use another'
                });
            }

            user = await userService.doesUserExist(req.body.username);
            if (user) {
                return res.send({
                    success: false,
                    message: 'An account with that name already exists, please choose another'
                });
            }

            const emailBlockKey = configService.getValueForSection('lobby', 'emailBlockKey');
            if (
                configService.getValueForSection('lobby', 'blockDisposableEmail') &&
                emailBlockKey
            ) {
                const domain = req.body.email.substring(req.body.email.lastIndexOf('@') + 1);
                try {
                    const response = await util.httpRequest(
                        `http://check.block-disposable-email.com/easyapi/json/${emailBlockKey}/${domain}`,
                        { allowedHosts: ['check.block-disposable-email.com'] }
                    );
                    const answer = JSON.parse(response);

                    if (answer.request_status !== 'success') {
                        logger.warn(`Failed to check email address ${answer}`);
                    }

                    if (answer.domain_status === 'block') {
                        logger.warn(
                            `Blocking ${domain} from registering the account ${req.body.username}`
                        );
                        return res.send({
                            success: false,
                            message:
                                'One time use email services are not permitted on this site.  Please use a real email address'
                        });
                    }
                } catch (err) {
                    logger.warn(`Could not valid email address ${domain}`, err);
                }
            }

            let passwordHash;

            try {
                passwordHash = await bcrypt.hash(req.body.password, 10);
            } catch (error) {
                logger.error(error);

                res.send({
                    success: false,
                    message: 'An error occurred registering your account, please try again later.'
                });
            }

            const ip = getRequestIp(req);

            try {
                const lookup = await banlistService.getEntryByIp(ip);
                if (lookup) {
                    return res.send({
                        success: false,
                        message:
                            'An error occurred registering your account, please try again later.'
                    });
                }
            } catch (err) {
                logger.error(err);

                return res.send({
                    success: false,
                    message: 'An error occurred registering your account, please try again later.'
                });
            }

            const newUser = {
                password: passwordHash,
                registered: new Date(),
                username: req.body.username,
                avatar: req.body.username,
                email: req.body.email,
                challonge: req.body.challonge,
                registerIp: ip,
                termsVersion: CurrentTermsVersion
            };

            if (configService.getValueForSection('lobby', 'requireActivation')) {
                const expiration = moment().utc().add(7, 'days');
                const formattedExpiration = expiration.format('YYYYMMDD-HH:mm:ss');
                const hmac = crypto.createHmac(
                    'sha512',
                    configService.getValueForSection('lobby', 'hmacSecret')
                );

                const activationToken = hmac
                    .update(`ACTIVATE ${req.body.username} ${formattedExpiration}`)
                    .digest('hex');

                newUser.verified = false;
                newUser.activationToken = activationToken;
                newUser.activationTokenExpiry = expiration;
            } else {
                newUser.verified = true;
            }

            user = await userService.addUser(newUser);

            if (configService.getValueForSection('lobby', 'requireActivation')) {
                const publicUrl = getPublicUrl();
                const url = `${publicUrl}/activation?id=${user.id}&token=${newUser.activationToken}`;
                const emailText =
                    `Hi,\n\nSomeone, hopefully you, has requested an account named ${newUser.username} to be created on ${appName} (${publicUrl}).  If this was you, click this link ${url} to complete the process.\n\n` +
                    'If you did not request this please disregard this email.\n' +
                    'Kind regards,\n\n' +
                    `${appName} team`;

                await emailService.sendEmail(
                    user.email,
                    `${appName} - Account activation`,
                    emailText
                );
            }

            res.send({ success: true });

            try {
                await getRandomAvatar(user);
            } catch (error) {
                logger.error(`Error downloading avatar for ${user.username}`, error);
            }
        })
    );

    server.post(
        '/api/account/activate',
        accountTokenLimiter,
        wrapAsync(async (req, res) => {
            if (!req.body.id || !req.body.token) {
                return res.send({ success: false, message: 'Invalid parameters' });
            }

            if (!req.body.id.match(/^[a-f\d]{24}$/i)) {
                return res.send({ success: false, message: 'Invalid parameters' });
            }

            const user = await userService.getUserById(req.body.id);
            if (!user) {
                return res.send({
                    success: false,
                    message:
                        'An error occurred activating your account, check the url you have entered and try again.'
                });
            }

            if (!user.activationToken) {
                logger.error('Got unexpected activate request for user %s', user.username);

                return res.send({
                    success: false,
                    message:
                        'An error occurred activating your account, check the url you have entered and try again.'
                });
            }

            const now = moment().utc();
            if (user.activationTokenExpiry < now) {
                logger.error('Token expired for %s', user.username);

                return res.send({
                    success: false,
                    message: 'The activation token you have provided has expired.'
                });
            }

            const hmac = crypto.createHmac(
                'sha512',
                configService.getValueForSection('lobby', 'hmacSecret')
            );
            const resetToken = hmac
                .update(
                    'ACTIVATE ' +
                        user.username +
                        ' ' +
                        moment(user.activationTokenExpiry).format('YYYYMMDD-HH:mm:ss')
                )
                .digest('hex');

            if (resetToken !== req.body.token) {
                logger.error('Invalid activation token for %s', user.username);

                return res.send({
                    success: false,
                    message:
                        'An error occurred activating your account, check the url you have entered and try again.'
                });
            }

            try {
                await userService.activateUser(user);
            } catch (error) {
                logger.error('Error activating', error);

                return res.send({
                    success: false,
                    message:
                        'An error occurred activating your account, check the url you have entered and try again.'
                });
            }

            res.send({ success: true });
        })
    );

    server.post(
        '/api/account/check-username',
        lookupLimiter,
        wrapAsync(async (req, res) => {
            const user = await userService.doesUserExist(req.body.username);
            if (user) {
                return res.send({
                    success: true,
                    message: 'An account with that name already exists, please choose another'
                });
            }

            return res.send({ success: true });
        })
    );

    server.post(
        '/api/account/logout',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res, next) => {
            req.params.username = req.user ? req.user.username : undefined;

            const user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            try {
                await userService.clearUserSessions(user.username);
            } catch (err) {
                return next(err);
            }

            user.tokens = [];

            res.send({ success: true });
        })
    );

    server.post(
        '/api/account/terms',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await userService.getFullUserByUsername(req.user.username);
            if (!user) {
                return res.status(404).send({ success: false, message: 'User not found' });
            }

            await userService.acceptTerms(user.id, CurrentTermsVersion);

            res.send({ success: true });
        })
    );

    server.post(
        '/api/account/checkauth',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await userService.getFullUserByUsername(req.user.username);
            const userDetails = user.getWireSafeDetails();
            let isSupporter = false;

            if (user.patreon && user.patreon.refresh_token) {
                userDetails.patreon = await patreonService.getPatreonStatusForUser(user);

                if (userDetails.patreon === 'none') {
                    delete userDetails.patreon;

                    const ret = await patreonService.refreshTokenForUser(user);
                    if (ret) {
                        userDetails.patreon = await patreonService.getPatreonStatusForUser(user);
                    }
                }
            }

            if (userDetails.patreon === 'pledged') {
                isSupporter = true;
            }

            if (isSupporter !== req.user.permissions.isSupporter) {
                if (!req.user.permissions.keepsSupporterWithNoPatreon) {
                    userDetails.permissions.isSupporter = req.user.permissions.isSupporter =
                        isSupporter;
                    await userService.setSupporterStatus(user.id, isSupporter);
                }
            }

            res.send({ success: true, user: userDetails });
        })
    );

    server.post(
        '/api/account/login',
        wrapAsync(async (req, res) => {
            if (!req.body.username || typeof req.body.username !== 'string') {
                return res.send({ success: false, message: 'Username must be specified' });
            }

            if (!req.body.password || typeof req.body.password !== 'string') {
                return res.send({ success: false, message: 'Password must be specified' });
            }

            const ip = getRequestIp(req);
            const usernameKey = req.body.username.toLowerCase();
            if (loginLimiter.isBlocked(ip) || loginUserLimiter.isBlocked(usernameKey)) {
                return res.send({
                    success: false,
                    message: 'Too many failed login attempts.  Please try again later'
                });
            }

            const user = await userService.getFullUserByUsername(req.body.username);
            if (!user || user.disabled) {
                // Do the same work as a real login so response times don't reveal which accounts exist
                await verifyPassword(req.body.password, getDummyPasswordHash());

                loginLimiter.recordFailure(ip);
                loginUserLimiter.recordFailure(usernameKey);
                return res.send({ success: false, message: 'Invalid username/password' });
            }

            let isValidPassword;
            try {
                isValidPassword = await verifyPassword(req.body.password, user.password);
            } catch (err) {
                logger.error(err);

                return res.send({
                    success: false,
                    message:
                        'There was an error validating your login details.  Please try again later'
                });
            }

            if (!isValidPassword) {
                loginLimiter.recordFailure(ip);
                loginUserLimiter.recordFailure(usernameKey);
                return res.send({ success: false, message: 'Invalid username/password' });
            }

            loginLimiter.reset(ip);
            loginUserLimiter.reset(usernameKey);

            if (!user.verified) {
                return res.send({
                    success: false,
                    message: 'You must verifiy your account before trying to log in'
                });
            }

            const userObj = user.getWireSafeDetails();

            const authToken = jwt.sign(userObj, configService.getValue('secret'), {
                expiresIn: '5m'
            });

            const refreshToken = await userService.addRefreshToken(user, authToken, ip);
            if (!refreshToken) {
                return res.send({
                    success: false,
                    message:
                        'There was an error validating your login details.  Please try again later'
                });
            }

            res.send({
                success: true,
                user: userObj,
                token: authToken,
                refreshToken: refreshToken
            });
        })
    );

    server.post(
        '/api/account/token',
        refreshLimiter,
        wrapAsync(async (req, res) => {
            if (!req.body.token) {
                return res.send({ success: false, message: 'Refresh token must be specified' });
            }

            const token = req.body.token;

            // An error answers 500, which the client retries, where success: false would sign it out
            const user = await userService.getFullUserByUsername(token.username, {
                throwOnError: true
            });
            if (!user) {
                return res.send({ success: false, message: 'Invalid refresh token' });
            }

            if (user.username !== token.username) {
                logger.error(
                    `Username ${user.username} did not match token username ${token.username}`
                );
                return res.send({ success: false, message: 'Invalid refresh token' });
            }

            const refreshToken = user.tokens.find((t) => {
                return t.id === token.id;
            });
            if (!refreshToken) {
                return res.send({ success: false, message: 'Invalid refresh token' });
            }

            if (!userService.verifyRefreshToken(user.username, refreshToken, token.token)) {
                return res.send({ success: false, message: 'Invalid refresh token' });
            }

            if (user.disabled) {
                return res.send({ success: false, message: 'Invalid refresh token' });
            }

            const userObj = user.getWireSafeDetails();

            const ip = getRequestIp(req);

            const authToken = jwt.sign(userObj, configService.getValue('secret'), {
                expiresIn: '5m'
            });

            await userService.updateRefreshTokenUsage(refreshToken.id, ip);

            res.send({ success: true, user: userObj, token: authToken });
        })
    );

    server.post(
        '/api/account/password-reset-finish',
        accountTokenLimiter,
        wrapAsync(async (req, res) => {
            if (!req.body.id || !req.body.token || !req.body.newPassword) {
                return res.send({ success: false, message: 'Invalid parameters' });
            }

            const message = validatePassword(req.body.newPassword);
            if (message) {
                return res.send({ success: false, message: message });
            }

            const user = await userService.getUserById(req.body.id);
            if (!user) {
                return res.send({
                    success: false,
                    message:
                        'An error occurred resetting your password, check the url you have entered and try again.'
                });
            }

            if (!user.resetToken) {
                logger.error('Got unexpected reset request for user %s', user.username);

                return res.send({
                    success: false,
                    message:
                        'An error occurred resetting your password, check the url you have entered and try again.'
                });
            }

            const now = moment().utc();
            if (user.tokenExpires < now) {
                logger.error('Token expired for %s', user.username);

                return res.send({
                    success: false,
                    message: 'The reset token you have provided has expired.'
                });
            }

            const hmac = crypto.createHmac(
                'sha512',
                configService.getValueForSection('lobby', 'hmacSecret')
            );
            const resetToken = hmac
                .update(
                    'RESET ' +
                        user.username +
                        ' ' +
                        moment(user.tokenExpires).format('YYYYMMDD-HH:mm:ss')
                )
                .digest('hex');

            if (resetToken !== req.body.token) {
                logger.error(`Invalid reset token for ${user.username}`);

                return res.send({
                    success: false,
                    message:
                        'An error occurred resetting your password, check the url you have entered and try again.'
                });
            }

            const resetUser = user;

            const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
            await userService.setPassword(resetUser, passwordHash);
            await userService.clearResetToken(resetUser);
            await userService.clearUserSessions(resetUser.username);

            res.send({ success: true });
        })
    );

    server.post(
        '/api/account/password-reset',
        accountTokenLimiter,
        wrapAsync(async (req, res) => {
            const response = await util.httpRequest('https://hcaptcha.com/siteverify', {
                method: 'POST',
                allowedHosts: ['hcaptcha.com'],
                form: {
                    secret: configService.getValue('captchaKey'),
                    response: req.body.captcha,
                    remoteip: req.ip
                }
            });
            const answer = JSON.parse(response);

            if (!answer.success) {
                return res.send({
                    success: false,
                    message: 'Please complete the captcha correctly'
                });
            }

            res.send({ success: true });

            let user = await userService.getUserByUsername(req.body.username);
            if (!user) {
                user = await userService.getUserByEmail(req.body.username);

                if (!user) {
                    logger.info('Username %s not found for password reset', req.body.username);

                    return;
                }
            }

            const expiration = moment().utc().add(4, 'hours');
            const formattedExpiration = expiration.format('YYYYMMDD-HH:mm:ss');
            const hmac = crypto.createHmac(
                'sha512',
                configService.getValueForSection('lobby', 'hmacSecret')
            );

            const resetToken = hmac
                .update(`RESET ${user.username} ${formattedExpiration}`)
                .digest('hex');

            try {
                await userService.setResetToken(user, resetToken, expiration);
            } catch (err) {
                return;
            }

            const publicUrl = getPublicUrl();
            const url = `${publicUrl}/reset-password?id=${user.id}&token=${resetToken}`;
            const emailText =
                `Hi,\n\nSomeone, hopefully you, has requested the password for ${user.username} on ${appName} (${publicUrl}) to be reset.  If this was you, click this link ${url} to complete the process.\n\n` +
                'If you did not request this reset, do not worry, your account has not been affected and your password has not been changed, just ignore this email.\n' +
                'Kind regards,\n\n' +
                `${appName} team`;

            await emailService.sendEmail(user.email, `${appName} - Password reset`, emailText);
        })
    );

    server.put(
        '/api/account/:username',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const userToSet = req.body.data;
            let message;

            if (req.user.username !== req.params.username) {
                return res.status(403).send({ message: 'Unauthorized' });
            }

            let user = await userService.getFullUserByUsername(req.params.username);
            if (!user) {
                return res.status(404).send({ message: 'Not found' });
            }

            message = validateUserName(userToSet.username);
            if (message) {
                return res.send({ success: false, message: message });
            }

            message = validateEmail(userToSet.email);
            if (message) {
                return res.send({ success: false, message: message });
            }

            if (user.username !== userToSet.username) {
                // Games know their players by name, so a player renamed mid-game couldn't get back in
                if (options.isUserInGame?.(user.username)) {
                    return res.send({
                        success: false,
                        message: "You can't change your username while you're in a game"
                    });
                }

                const userTest = await userService.doesUserExist(userToSet.username);
                if (userTest) {
                    return res.send({
                        success: false,
                        message: 'An account with that name already exists, please choose another'
                    });
                }
            }

            if (userToSet.avatar && !isValidImage(userToSet.avatar)) {
                return res.status(400).send({ success: false, message: 'Avatar must be image' });
            }

            const isChangingPassword = !!userToSet.password;
            const isChangingEmail =
                userToSet.email.toLowerCase() !== (user.email || '').toLowerCase();

            if (isChangingPassword) {
                message = validatePassword(userToSet.password);
                if (message) {
                    return res.send({ success: false, message: message });
                }
            }

            if (isChangingPassword || isChangingEmail) {
                const ip = getRequestIp(req);
                if (loginLimiter.isBlocked(ip)) {
                    return res.send({
                        success: false,
                        message: 'Too many failed password attempts.  Please try again later'
                    });
                }

                if (!userToSet.currentPassword) {
                    return res.send({
                        success: false,
                        message:
                            'You must enter your current password to change your email address or password'
                    });
                }

                let isValidPassword;
                try {
                    isValidPassword = await verifyPassword(
                        userToSet.currentPassword,
                        user.password
                    );
                } catch (err) {
                    logger.error(err);

                    return res.send({
                        success: false,
                        message:
                            'There was an error validating your password.  Please try again later'
                    });
                }

                if (!isValidPassword) {
                    loginLimiter.recordFailure(ip);
                    return res.send({
                        success: false,
                        message: 'Your current password is incorrect'
                    });
                }

                loginLimiter.reset(ip);
            }

            if (isChangingEmail) {
                const existingUser = await userService.getUserByEmail(userToSet.email);
                if (existingUser && existingUser.id !== user.id) {
                    return res.send({
                        success: false,
                        message: 'An account with that email already exists, please use another'
                    });
                }
            }

            const isChangingUsername = user.username !== userToSet.username;
            const oldUsername = user.username;

            user = user.getDetails();

            user.username = userToSet.username;
            user.email = userToSet.email;
            const oldAvatar = user.settings.avatar;

            user.settings = userToSet.settings;
            user.settings.avatar = oldAvatar;
            user.settings.hud = sanitizeHud(userToSet.settings?.hud);

            if (userToSet.password && userToSet.password !== '') {
                user.password = await bcrypt.hash(userToSet.password, 10);
            }

            user.challonge = userToSet.challonge;

            if (userToSet.avatar) {
                user.settings.avatar = await processAvatar(userToSet, user);
            }

            await userService.update(user);

            if (isChangingUsername) {
                try {
                    await userService.moveBlocklistEntries(oldUsername, user.username);
                } catch (err) {
                    logger.error('Failed to move blocks to a new username', err);
                }
            }

            const updatedUser = await userService.getUserById(user.id);
            const safeUser = updatedUser.getWireSafeDetails();
            let authToken;
            let refreshToken;

            if (!safeUser.disabled && !safeUser.verified) {
                authToken = jwt.sign(safeUser, configService.getValue('secret'), {
                    expiresIn: '5m'
                });
            }

            // A new password signs out every other session, and refresh tokens are tied to the
            // username, so in both cases hand this session a fresh set of tokens
            if (isChangingPassword || isChangingUsername) {
                await userService.clearUserSessions(updatedUser.username);

                authToken = jwt.sign(safeUser, configService.getValue('secret'), {
                    expiresIn: '5m'
                });
                refreshToken = await userService.addRefreshToken(
                    updatedUser,
                    authToken,
                    getRequestIp(req)
                );
            }

            res.send(
                Object.assign(
                    { success: true },
                    { user: updatedUser.getWireSafeDetails(), token: authToken, refreshToken }
                )
            );
        })
    );

    server.get(
        '/api/account/:username/sessions',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            const tokens = user.tokens || [];

            res.send({
                success: true,
                tokens: tokens
                    .sort((a, b) => {
                        return a.lastUsed < b.lastUsed;
                    })
                    .map((t) => {
                        return {
                            id: t.id,
                            ip: t.ip,
                            lastUsed: t.lastUsed
                        };
                    })
            });
        })
    );

    server.delete(
        '/api/account/:username/sessions/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (!req.params.username) {
                return res.send({ success: false, message: 'Username is required' });
            }

            if (!req.params.id) {
                return res.send({ success: false, message: 'Session Id is required' });
            }

            const user = await checkAuth(req, res);
            if (!user) {
                return;
            }

            const session = await userService.getRefreshTokenById(user.id, req.params.id);
            if (!session) {
                return res.status(404).send({ message: 'Not found' });
            }

            await userService.removeRefreshToken(user.id, req.params.id);

            res.send({
                success: true,
                message: 'Session deleted successfully',
                tokenId: req.params.id
            });
        })
    );

    server.get(
        '/api/account/:username/blocklist',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            const blockList = user.blockList || [];
            res.send({ success: true, blockList: blockList.sort() });
        })
    );

    server.post(
        '/api/account/:username/blocklist',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            if (!user.blockList) {
                user.blockList = [];
            }

            const lowerCaseUser = req.body.username.toLowerCase();

            if (
                user.blockList.find((user) => {
                    return user === lowerCaseUser;
                })
            ) {
                return res.send({ success: false, message: 'Entry already on block list' });
            }

            try {
                await userService.addBlocklistEntry(user, lowerCaseUser);
            } catch (err) {
                return res.send({ success: false, message: 'Block list entry failed to add' });
            }

            user.blockList.push(lowerCaseUser);

            userService.emit('onBlocklistChanged', {
                username: user.username,
                blockList: user.blockList
            });

            const updatedUser = await userService.getUserById(user.id);

            res.send({
                success: true,
                message: 'Block list entry added successfully',
                username: lowerCaseUser,
                user: updatedUser.getWireSafeDetails()
            });
        })
    );

    server.delete(
        '/api/account/:username/blocklist/:entry',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            let user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            user = user.getDetails();

            if (!req.params.entry) {
                return res.send({ success: false, message: 'Parameter "entry" is required' });
            }

            if (!user.blockList) {
                user.blockList = [];
            }

            const lowerCaseUser = req.params.entry.toLowerCase();

            if (
                !user.blockList.find((user) => {
                    return user === lowerCaseUser;
                })
            ) {
                return res.status(404).send({ message: 'Not found' });
            }

            try {
                await userService.deleteBlocklistEntry(user, lowerCaseUser);
            } catch (err) {
                return res.send({ success: false, message: 'Block list entry failed to remove' });
            }

            user.blockList = user.blockList.filter((user) => {
                return user !== lowerCaseUser;
            });

            userService.emit('onBlocklistChanged', {
                username: user.username,
                blockList: user.blockList
            });

            const updatedUser = await userService.getUserById(user.id);

            res.send({
                success: true,
                message: 'Block list entry removed successfully',
                username: lowerCaseUser,
                user: updatedUser.getWireSafeDetails()
            });
        })
    );

    server.post(
        '/api/account/:username/delete',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await checkAuth(req, res);
            if (!user) {
                return;
            }

            if (!req.body.password) {
                return res.send({ success: false, message: 'Password must be specified' });
            }

            const ip = getRequestIp(req);
            const usernameKey = user.username.toLowerCase();
            if (loginLimiter.isBlocked(ip) || loginUserLimiter.isBlocked(usernameKey)) {
                return res.send({
                    success: false,
                    message: 'Too many failed password attempts.  Please try again later'
                });
            }

            let isValidPassword;
            try {
                isValidPassword = await verifyPassword(req.body.password, user.password);
            } catch (err) {
                logger.error(err);
                return res.send({
                    success: false,
                    message:
                        'There was an error validating your login details.  Please try again later'
                });
            }

            if (!isValidPassword) {
                loginLimiter.recordFailure(ip);
                loginUserLimiter.recordFailure(usernameKey);
                return res.send({ success: false, message: 'Invalid username/password' });
            }

            loginLimiter.reset(ip);
            loginUserLimiter.reset(usernameKey);

            const oldAvatar = user.settings && user.settings.avatar;
            const oldCustomBackground = user.settings && user.settings.customBackground;

            await userService.anonymizeUser(user);

            removePng('public/img/avatar', oldAvatar);
            removePng('public/img/bgs', oldCustomBackground);

            return res.send({ success: true });
        })
    );

    server.post(
        '/api/account/linkPatreon',
        accountTokenLimiter,
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            req.params.username = req.user ? req.user.username : undefined;

            let user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            if (!req.body.code) {
                return res.send({ success: false, message: 'Code is required' });
            }

            user = await patreonService.linkAccount(req.params.username, req.body.code);
            if (!user) {
                return res.send({
                    success: false,
                    message:
                        'An error occurred syncing your patreon account.  Please try again later.'
                });
            }

            const status = await patreonService.getPatreonStatusForUser(user);

            // 'none' means the status lookup failed, so leave the supporter role alone rather than guess
            const isSupporter = status === 'pledged';
            if (
                status !== 'none' &&
                !user.permissions.keepsSupporterWithNoPatreon &&
                isSupporter !== !!user.permissions.isSupporter
            ) {
                try {
                    await userService.setSupporterStatus(user.id, isSupporter);

                    user.permissions.isSupporter = req.user.permissions.isSupporter = isSupporter;
                } catch (err) {
                    logger.error('Failed to update supporter status after linking patreon', err);
                }
            }

            // The account is linked even if the status lookup failed
            return res.send({
                success: true,
                patreon: status === 'none' ? 'linked' : status,
                isSupporter: !!user.permissions.isSupporter
            });
        })
    );

    server.post(
        '/api/account/unlinkPatreon',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            req.params.username = req.user ? req.user.username : undefined;

            const user = await checkAuth(req, res);

            if (!user) {
                return;
            }

            const ret = await patreonService.unlinkAccount(req.params.username);
            if (!ret) {
                return res.send({
                    success: false,
                    message:
                        'An error occurred unlinking your patreon account.  Please try again later.'
                });
            }

            let isSupporter = !!user.isSupporter;
            if (isSupporter && !user.keepsSupporter) {
                try {
                    await userService.setSupporterStatus(user.id, false);
                    isSupporter = false;
                } catch (err) {
                    logger.error('Failed to remove supporter status after unlinking patreon', err);
                }
            }

            return res.send({ success: true, isSupporter });
        })
    );
};

async function checkAuth(req, res) {
    const user = await userService.getFullUserByUsername(req.params.username);

    if (!req.user) {
        res.status(401).send({ message: 'Unauthorized' });

        return null;
    }

    if (req.user.username !== req.params.username) {
        res.status(403).send({ message: 'Forbidden' });

        return null;
    }

    if (!user) {
        res.status(404).send({ message: 'Not found' });

        return null;
    }

    return user;
}
