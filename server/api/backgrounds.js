const passport = require('passport');

const ConfigService = require('../services/ConfigService');
const UserService = require('../services/UserService');
const { readImageInfo } = require('../imageInfo');
const { removePng } = require('../imageFiles');
const { backgroundUploadLimiter, storedImageLimiter } = require('../rateLimits');
const { ImageTokenPattern, readImageBody, sendStoredImage } = require('../storedImages');
const { wrapAsync } = require('../util');

// Keep in step with client/Components/Profile/prepareBackground.js
const MaxBackgroundBytes = 2 * 1024 * 1024;
const MaxBackgroundDimension = 4096;

module.exports.init = function (server, options = {}) {
    const userService = options.userService || new UserService(new ConfigService());

    const findOwnUser = async (req, res) => {
        if (!req.user || req.user.username !== req.params.username) {
            res.status(403).send({ success: false, message: 'Forbidden' });
            return undefined;
        }

        const user = await userService.getUserByUsername(req.params.username);
        if (!user) {
            res.status(404).send({ success: false, message: 'Not found' });
            return undefined;
        }

        return user;
    };

    const sendUser = async (res, user) => {
        const updated = await userService.getUserById(user.id);

        res.send({ success: true, user: updated.getWireSafeDetails() });
    };

    server.put(
        '/api/account/:username/background',
        passport.authenticate('jwt', { session: false }),
        backgroundUploadLimiter,
        readImageBody(MaxBackgroundBytes),
        wrapAsync(async (req, res) => {
            const user = await findOwnUser(req, res);
            if (!user) {
                return;
            }

            // A copy, so the image can't be a JSON array or string that came in as the body
            const image = Buffer.isBuffer(req.body) ? Buffer.from(req.body) : undefined;
            const info = readImageInfo(image);
            if (!info) {
                return res.status(400).send({
                    success: false,
                    message: 'Backgrounds must be a PNG, JPEG or WebP image'
                });
            }

            if (info.width > MaxBackgroundDimension || info.height > MaxBackgroundDimension) {
                return res.status(400).send({
                    success: false,
                    message: `Backgrounds can be at most ${MaxBackgroundDimension} pixels wide or high`
                });
            }

            await userService.setCustomBackground(user, {
                contentType: info.type,
                image
            });
            removePng('public/img/bgs', user.settings.customBackground);

            await sendUser(res, user);
        })
    );

    server.delete(
        '/api/account/:username/background',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            const user = await findOwnUser(req, res);
            if (!user) {
                return;
            }

            await userService.removeCustomBackground(user);
            removePng('public/img/bgs', user.settings.customBackground);

            await sendUser(res, user);
        })
    );

    // Public so the board can use it as a CSS background, which can't send credentials
    server.get(
        '/api/backgrounds/:token',
        storedImageLimiter,
        wrapAsync(async (req, res) => {
            const background = ImageTokenPattern.test(req.params.token)
                ? await userService.getCustomBackground(req.params.token)
                : undefined;

            sendStoredImage(res, background);
        })
    );
};
