const fs = require('fs');
const path = require('path');

const logger = require('./log.js');

function sanitizePathSegment(input) {
    return String(input || '').replace(/[^A-Za-z0-9_-]/g, '');
}

function buildPngPath(baseDir, name) {
    const safeName = sanitizePathSegment(name);
    if (!safeName) {
        throw new Error('Invalid file name');
    }

    const resolvedBase = path.resolve(baseDir);
    const resolvedFile = path.resolve(resolvedBase, `${safeName}.png`);

    if (!resolvedFile.startsWith(resolvedBase + path.sep)) {
        throw new Error('Invalid file path');
    }

    return resolvedFile;
}

function removePng(baseDir, name) {
    if (!name) {
        return;
    }

    try {
        const resolvedPath = buildPngPath(baseDir, name);
        if (fs.existsSync(resolvedPath)) {
            fs.unlinkSync(resolvedPath);
        }
    } catch (err) {
        logger.warn(`Failed to resolve file path for ${name}`, err);
    }
}

module.exports = { buildPngPath, removePng, sanitizePathSegment };
