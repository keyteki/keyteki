const fs = require('fs');
const path = require('path');
const { randomUUID } = require('node:crypto');

const logger = require('../log');
const util = require('../util');

const masterVaultHost = 'mastervault-storage-prod.s3.amazonaws.com';
const folder = path.join('public', 'img', 'accolades');
const saving = new Map();

const fileNameOf = (url) => {
    let parsed;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }

    if (parsed.protocol !== 'https:' || parsed.hostname !== masterVaultHost) {
        return null;
    }

    const name = path.posix.basename(parsed.pathname);
    return /^[\w-]+\.(png|jpe?g|webp)$/i.test(name) ? name : null;
};

const save = async (url, fileName) => {
    const file = path.join(folder, fileName);
    try {
        await fs.promises.access(file);
        return true;
    } catch {
        // Not saved yet
    }

    const image = await util.httpRequest(url, { encoding: null, allowedHosts: [masterVaultHost] });
    await fs.promises.mkdir(folder, { recursive: true });
    // Another lobby shares the folder, so it must never see a half-written file or write to the
    // same partial one. Lobbies in separate containers can have the same pid.
    const partial = `${file}.${randomUUID()}.part`;
    try {
        await fs.promises.writeFile(partial, image);
        await fs.promises.rename(partial, file);
    } catch (err) {
        await fs.promises.rm(partial, { force: true }).catch(() => {});
        throw err;
    }
    return true;
};

// The site's path for a Master Vault accolade image, saved locally on first use, as the CSP only allows our own images
const localAccoladeImage = async (url) => {
    const fileName = fileNameOf(url);
    if (!fileName) {
        return undefined;
    }

    if (!saving.has(fileName)) {
        saving.set(
            fileName,
            save(url, fileName).catch((err) => {
                saving.delete(fileName);
                logger.warn(`Failed to save accolade image ${url}: ${err.message}`);
                return false;
            })
        );
    }

    return (await saving.get(fileName)) ? `/img/accolades/${fileName}` : undefined;
};

const withLocalImages = (accolades) =>
    Promise.all(
        accolades.map(async (accolade) => ({
            ...accolade,
            image: await localAccoladeImage(accolade.image)
        }))
    );

module.exports = { localAccoladeImage, withLocalImages };
