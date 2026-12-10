const passport = require('passport');

const ServiceFactory = require('../services/ServiceFactory');
const logger = require('../log');
const { readImageInfo } = require('../imageInfo');
const { bannerUploadLimiter, storedImageLimiter } = require('../rateLimits');
const { ImageTokenPattern, readImageBody, sendStoredImage } = require('../storedImages');
const { wrapAsync } = require('../util');

// Keep in step with client/Components/Banners/banners.js
const BannerWidth = 1800;
const BannerHeight = 300;
const MaxBannerBytes = 1024 * 1024;
const MaxBannerTitleLength = 100;
const MaxBannerUrlLength = 500;

const IdPattern = /^\d{1,9}$/;
const DatePattern = /^\d{4}-\d{2}-\d{2}$/;
const TimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

function readDate(value) {
    if (typeof value !== 'string' || !DatePattern.test(value)) {
        return undefined;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return !isNaN(date) && date.toISOString().startsWith(value) ? value : undefined;
}

function readTimestamp(value) {
    if (typeof value !== 'string' || !TimestampPattern.test(value)) {
        return undefined;
    }

    const date = new Date(value);

    return isNaN(date) ? undefined : date;
}

function readLink(value) {
    let url;
    try {
        url = new URL(value);
    } catch {
        return undefined;
    }

    return url.protocol === 'https:' && url.href.length <= MaxBannerUrlLength
        ? url.href
        : undefined;
}

function parseBanner(body = {}) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > MaxBannerTitleLength) {
        return { error: `Banners need a title of at most ${MaxBannerTitleLength} characters` };
    }

    let linkUrl = null;
    if (typeof body.linkUrl === 'string' && body.linkUrl.trim()) {
        linkUrl = readLink(body.linkUrl.trim());
        if (!linkUrl) {
            return {
                error: `The link must be an https address of at most ${MaxBannerUrlLength} characters`
            };
        }
    }

    let eventDate = null;
    if (body.eventDate) {
        eventDate = readDate(body.eventDate);
        if (!eventDate) {
            return { error: 'The event date is not a valid date' };
        }
    }

    const showFrom = readTimestamp(body.showFrom);
    const showUntil = readTimestamp(body.showUntil);
    if (!showFrom || !showUntil) {
        return { error: 'Banners need a date to start and stop showing' };
    }

    if (showUntil <= showFrom) {
        return { error: 'Banners must stop showing after they start' };
    }

    return { banner: { title, linkUrl, eventDate, showFrom, showUntil } };
}

const authenticate = passport.authenticate('jwt', { session: false });

function requireBannerManager(req, res, next) {
    if (!req.user.permissions?.canManageBanners) {
        return res.status(403).send({ success: false, message: 'Forbidden' });
    }

    next();
}

function requireBannerId(req, res, next) {
    if (!IdPattern.test(req.params.id)) {
        return res.status(404).send({ success: false, message: 'Banner not found' });
    }

    next();
}

module.exports.parseBanner = parseBanner;

module.exports.init = function (server, options = {}) {
    const bannerService = options.bannerService || ServiceFactory.bannerService();

    const saveBanner = async (req, res, save) => {
        const { banner, error } = parseBanner(req.body);
        if (error) {
            return res.status(400).send({ success: false, message: error });
        }

        try {
            const saved = await save(banner);
            if (!saved) {
                return res.status(404).send({ success: false, message: 'Banner not found' });
            }

            res.send({ success: true, banner: saved });
        } catch (err) {
            logger.error('Error saving banner %s', err);
            res.status(500).send({
                success: false,
                message: 'An error occurred saving the banner'
            });
        }
    };

    server.get(
        '/api/banners',
        wrapAsync(async (req, res) => {
            res.send({ success: true, banners: await bannerService.getCachedActiveBanners() });
        })
    );

    server.get(
        '/api/banners/all',
        authenticate,
        requireBannerManager,
        wrapAsync(async (req, res) => {
            res.send({ success: true, banners: await bannerService.getBanners() });
        })
    );

    server.post(
        '/api/banners',
        authenticate,
        requireBannerManager,
        wrapAsync(async (req, res) => {
            await saveBanner(req, res, (banner) =>
                bannerService.addBanner(banner, req.user.username)
            );
        })
    );

    server.put(
        '/api/banners/:id',
        authenticate,
        requireBannerManager,
        requireBannerId,
        wrapAsync(async (req, res) => {
            await saveBanner(req, res, (banner) =>
                bannerService.updateBanner(req.params.id, banner)
            );
        })
    );

    server.delete(
        '/api/banners/:id',
        authenticate,
        requireBannerManager,
        requireBannerId,
        wrapAsync(async (req, res) => {
            if (!(await bannerService.deleteBanner(req.params.id))) {
                return res.status(404).send({ success: false, message: 'Banner not found' });
            }

            res.send({ success: true, id: req.params.id });
        })
    );

    server.put(
        '/api/banners/:id/image',
        authenticate,
        requireBannerManager,
        requireBannerId,
        bannerUploadLimiter,
        readImageBody(MaxBannerBytes),
        wrapAsync(async (req, res) => {
            // A copy, so the image can't be a JSON array or string that came in as the body
            const image = Buffer.isBuffer(req.body) ? Buffer.from(req.body) : undefined;
            const info = readImageInfo(image);
            if (!info) {
                return res.status(400).send({
                    success: false,
                    message: 'Banner images must be a PNG, JPEG or WebP image'
                });
            }

            if (info.width !== BannerWidth || info.height !== BannerHeight) {
                return res.status(400).send({
                    success: false,
                    message: `Banner images must be ${BannerWidth} by ${BannerHeight} pixels`
                });
            }

            const banner = await bannerService.setImage(req.params.id, {
                contentType: info.type,
                image
            });
            if (!banner) {
                return res.status(404).send({ success: false, message: 'Banner not found' });
            }

            res.send({ success: true, banner });
        })
    );

    server.get(
        '/api/banners/images/:token',
        storedImageLimiter,
        wrapAsync(async (req, res) => {
            const image = ImageTokenPattern.test(req.params.token)
                ? await bannerService.getImage(req.params.token)
                : undefined;

            sendStoredImage(res, image);
        })
    );
};
