const { db, resetDatabase } = require('../helpers/database');
const BannerService = require('../../../../server/services/BannerService');

describe('BannerService', function () {
    const now = new Date('2026-11-17T12:00:00Z');

    const banner = (overrides = {}) => ({
        title: 'Winter Vault Tour',
        linkUrl: 'https://example.com/winter',
        eventDate: '2026-12-12',
        showFrom: new Date('2026-11-01T00:00:00Z'),
        showUntil: new Date('2026-12-13T00:00:00Z'),
        ...overrides
    });

    /** @type {BannerService} */
    let service;

    beforeEach(async function () {
        await resetDatabase();
        service = new BannerService();
    });

    it('should add a banner and return it with its window', async function () {
        const added = await service.addBanner(banner(), 'Organiser');

        expect(added).toEqual({
            id: expect.any(String),
            title: 'Winter Vault Tour',
            linkUrl: 'https://example.com/winter',
            eventDate: '2026-12-12',
            image: null,
            showFrom: new Date('2026-11-01T00:00:00Z'),
            showUntil: new Date('2026-12-13T00:00:00Z'),
            createdBy: 'Organiser',
            createdAt: expect.any(Date)
        });
    });

    it('should only list banners with an image inside their window, soonest event first', async function () {
        const withImage = async (values) => {
            const added = await service.addBanner(banner(values));
            await service.setImage(added.id, {
                contentType: 'image/png',
                image: Buffer.from(values.title)
            });

            return added;
        };

        const later = await withImage({ title: 'Later', eventDate: '2026-12-20' });
        const sooner = await withImage({ title: 'Sooner', eventDate: '2026-11-30' });
        const undated = await withImage({ title: 'Undated', eventDate: null });
        await withImage({
            title: 'Expired',
            showFrom: new Date('2026-10-01T00:00:00Z'),
            showUntil: new Date('2026-11-17T12:00:00Z')
        });
        await withImage({ title: 'Scheduled', showFrom: new Date('2026-11-18T00:00:00Z') });
        await service.addBanner(banner({ title: 'No image', eventDate: '2026-11-20' }));

        const active = await service.getActiveBanners(now);

        expect(active.map((b) => b.title)).toEqual(['Sooner', 'Later', 'Undated']);
        expect(active.map((b) => b.id)).toEqual([sooner.id, later.id, undated.id]);
        expect(active[0]).not.toHaveProperty('createdBy');
        expect(active[0]).not.toHaveProperty('showFrom');
        expect((await service.getBanners()).length).toBe(6);
    });

    it('should update a banner', async function () {
        const added = await service.addBanner(banner());

        const updated = await service.updateBanner(
            added.id,
            banner({ title: 'Renamed', linkUrl: null, eventDate: null })
        );

        expect(updated).toEqual(
            expect.objectContaining({ title: 'Renamed', linkUrl: null, eventDate: null })
        );
        expect(await service.updateBanner('999', banner())).toBeUndefined();
    });

    it('should cache the lobby banners until a banner changes', async function () {
        const added = await service.addBanner(
            banner({
                showFrom: new Date(Date.now() - 60000),
                showUntil: new Date(Date.now() + 3600000)
            })
        );
        await service.setImage(added.id, {
            contentType: 'image/png',
            image: Buffer.from('image')
        });

        expect(await service.getCachedActiveBanners()).toHaveLength(1);

        await db.query('DELETE FROM "Banners"');
        expect(await service.getCachedActiveBanners()).toHaveLength(1);

        await service.deleteBanner(added.id);
        expect(await service.getCachedActiveBanners()).toEqual([]);
    });

    it('should store and replace an image under a new token each time', async function () {
        const added = await service.addBanner(banner());

        const { image: first } = await service.setImage(added.id, {
            contentType: 'image/png',
            image: Buffer.from('first')
        });
        const updated = await service.setImage(added.id, {
            contentType: 'image/webp',
            image: Buffer.from('second')
        });
        const second = updated.image;

        expect(updated).toEqual({ ...added, image: second });
        expect(second).toMatch(/^[a-f0-9]{32}$/);
        expect(second).not.toBe(first);
        expect(await service.getImage(first)).toBeUndefined();
        expect(await service.getImage(second)).toEqual({
            contentType: 'image/webp',
            image: Buffer.from('second')
        });
    });

    it('should not store an image for a banner that does not exist', async function () {
        expect(
            await service.setImage('999', { contentType: 'image/png', image: Buffer.from('x') })
        ).toBeUndefined();
    });

    it('should delete a banner', async function () {
        const added = await service.addBanner(banner());

        expect(await service.deleteBanner(added.id)).toBe(true);
        expect(await service.deleteBanner(added.id)).toBe(false);
        expect(await service.getBanners()).toEqual([]);
    });

    it('should add the banner manager role', async function () {
        const rows = await db.query('SELECT "Name" FROM "Roles" WHERE "Id" = 17');

        expect(rows).toEqual([{ Name: 'BannerManager' }]);
    });
});
