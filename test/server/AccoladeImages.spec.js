const fs = require('fs');
const path = require('path');

const util = require('../../server/util');
const { localAccoladeImage, withLocalImages } = require('../../server/services/AccoladeImages');

const masterVault = 'https://mastervault-storage-prod.s3.amazonaws.com/media/accolades/';

describe('AccoladeImages', function () {
    let saved;

    beforeEach(function () {
        saved = new Set();
        vi.spyOn(fs.promises, 'access').mockImplementation(async (file) => {
            if (!saved.has(file)) {
                throw new Error('ENOENT');
            }
        });
        vi.spyOn(fs.promises, 'mkdir').mockResolvedValue(undefined);
        vi.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined);
        vi.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => saved.add(to));
        vi.spyOn(util, 'httpRequest').mockResolvedValue(Buffer.from('png'));
    });

    afterEach(function () {
        vi.restoreAllMocks();
    });

    it('downloads a Master Vault image once and gives its local path', async function () {
        const url = `${masterVault}Downloaded_Once.png`;

        const paths = await Promise.all([localAccoladeImage(url), localAccoladeImage(url)]);

        expect(paths).toEqual([
            '/img/accolades/Downloaded_Once.png',
            '/img/accolades/Downloaded_Once.png'
        ]);
        expect(util.httpRequest).toHaveBeenCalledTimes(1);
        expect(util.httpRequest).toHaveBeenCalledWith(url, {
            encoding: null,
            allowedHosts: ['mastervault-storage-prod.s3.amazonaws.com']
        });
        expect(saved.has(path.join('public', 'img', 'accolades', 'Downloaded_Once.png'))).toBe(
            true
        );
    });

    it('uses an image already on disk without downloading it', async function () {
        saved.add(path.join('public', 'img', 'accolades', 'Already_Saved.png'));

        expect(await localAccoladeImage(`${masterVault}Already_Saved.png`)).toBe(
            '/img/accolades/Already_Saved.png'
        );
        expect(util.httpRequest).not.toHaveBeenCalled();
    });

    it('refuses other hosts and unsafe file names', async function () {
        expect(await localAccoladeImage('https://example.com/media/accolades/Other.png')).toBe(
            undefined
        );
        expect(await localAccoladeImage(`${masterVault}..%2F..%2Fevil.png`)).toBe(undefined);
        expect(await localAccoladeImage(`${masterVault}script.js`)).toBe(undefined);
        expect(await localAccoladeImage(undefined)).toBe(undefined);
        expect(util.httpRequest).not.toHaveBeenCalled();
    });

    it('gives no image when the download fails, and tries again next time', async function () {
        const url = `${masterVault}Retried.png`;
        util.httpRequest.mockRejectedValueOnce(new Error('Request failed'));

        expect(await localAccoladeImage(url)).toBe(undefined);
        expect(await localAccoladeImage(url)).toBe('/img/accolades/Retried.png');
        expect(util.httpRequest).toHaveBeenCalledTimes(2);
    });

    it('writes each attempt to its own partial file, and removes it on failure', async function () {
        const url = `${masterVault}Partial.png`;
        vi.spyOn(fs.promises, 'rm').mockResolvedValue(undefined);
        fs.promises.rename.mockRejectedValueOnce(new Error('EIO'));

        expect(await localAccoladeImage(url)).toBe(undefined);
        expect(await localAccoladeImage(url)).toBe('/img/accolades/Partial.png');

        const [first, second] = fs.promises.writeFile.mock.calls.map(([file]) => file);
        expect(first).not.toBe(second);
        expect(fs.promises.rm).toHaveBeenCalledTimes(1);
        expect(fs.promises.rm).toHaveBeenCalledWith(first, { force: true });
    });

    it('swaps the image of each accolade and keeps the rest', async function () {
        const accolades = await withLocalImages([
            { id: 'a', name: 'Contender', image: `${masterVault}Contender.png`, shown: true }
        ]);

        expect(accolades).toEqual([
            { id: 'a', name: 'Contender', image: '/img/accolades/Contender.png', shown: true }
        ]);
    });
});
