const crypto = require('crypto');

const defaultDb = require('../db');

const BannerColumns = `"Id"::text AS "id", "Title" AS "title", "LinkUrl" AS "linkUrl",
    "EventDate"::text AS "eventDate", "ImageToken" AS "image"`;

const AdminColumns = `${BannerColumns}, "ShowFrom" AS "showFrom", "ShowUntil" AS "showUntil",
    "CreatedBy" AS "createdBy", "CreatedAt" AS "createdAt"`;

const ActiveCacheMs = 60 * 1000;

function bannerValues(banner) {
    return [
        banner.title,
        banner.linkUrl ?? null,
        banner.eventDate ?? null,
        banner.showFrom,
        banner.showUntil
    ];
}

class BannerService {
    constructor(db = defaultDb) {
        this.db = db;
        this.activeCache = undefined;
    }

    // Every lobby view asks for these. Writes on this server clear the cache, and the expiry
    // covers writes on other servers and banners starting or ending.
    getCachedActiveBanners() {
        const now = Date.now();
        if (!this.activeCache || this.activeCache.expires <= now) {
            const entry = {
                expires: now + ActiveCacheMs,
                banners: this.getActiveBanners(new Date(now))
            };
            entry.banners.catch(() => {
                if (this.activeCache === entry) {
                    this.activeCache = undefined;
                }
            });
            this.activeCache = entry;
        }

        return this.activeCache.banners;
    }

    getActiveBanners(now = new Date()) {
        return this.db.query(
            `SELECT ${BannerColumns} FROM "Banners"
            WHERE "ShowFrom" <= $1 AND "ShowUntil" > $1 AND "ImageToken" IS NOT NULL
            ORDER BY "EventDate" ASC NULLS LAST, "ShowUntil" ASC, "Id" ASC`,
            [now]
        );
    }

    getBanners() {
        return this.db.query(
            `SELECT ${AdminColumns} FROM "Banners" ORDER BY "ShowUntil" DESC, "Id" DESC`
        );
    }

    async addBanner(banner, createdBy) {
        const rows = await this.write(
            `INSERT INTO "Banners" ("Title", "LinkUrl", "EventDate", "ShowFrom", "ShowUntil", "CreatedBy")
            VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${AdminColumns}`,
            [...bannerValues(banner), createdBy]
        );

        return rows[0];
    }

    async updateBanner(id, banner) {
        const rows = await this.write(
            `UPDATE "Banners" SET "Title" = $1, "LinkUrl" = $2, "EventDate" = $3, "ShowFrom" = $4,
            "ShowUntil" = $5 WHERE "Id" = $6 RETURNING ${AdminColumns}`,
            [...bannerValues(banner), id]
        );

        return rows[0];
    }

    async deleteBanner(id) {
        const rows = await this.write('DELETE FROM "Banners" WHERE "Id" = $1 RETURNING "Id"', [id]);

        return rows.length > 0;
    }

    async setImage(id, { contentType, image }) {
        const token = crypto.randomBytes(16).toString('hex');
        const rows = await this.write(
            `UPDATE "Banners" SET "ImageToken" = $2, "ImageContentType" = $3, "Image" = $4
            WHERE "Id" = $1 RETURNING ${AdminColumns}`,
            [id, token, contentType, image]
        );

        return rows[0];
    }

    async getImage(token) {
        const rows = await this.db.query(
            'SELECT "ImageContentType", "Image" FROM "Banners" WHERE "ImageToken" = $1',
            [token]
        );

        return rows[0] && { contentType: rows[0].ImageContentType, image: rows[0].Image };
    }

    async write(text, params) {
        try {
            return await this.db.query(text, params);
        } finally {
            this.activeCache = undefined;
        }
    }
}

module.exports = BannerService;
