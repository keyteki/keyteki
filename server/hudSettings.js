const sizeRanges = {
    cards: { min: 0.5, max: 2 },
    interface: { min: 0.7, max: 1.6 }
};
const toggles = ['animations', 'overlays', 'keyboardShortcuts'];

function sanitizeHud(hud) {
    if (!hud || typeof hud !== 'object') {
        return null;
    }

    const result = {};
    for (const [key, { min, max }] of Object.entries(sizeRanges)) {
        const value = hud[key];
        if (typeof value === 'number' && Number.isFinite(value)) {
            result[key] = Math.round(Math.min(max, Math.max(min, value)) * 100) / 100;
        }
    }

    for (const key of toggles) {
        if (typeof hud[key] === 'boolean') {
            result[key] = hud[key];
        }
    }

    return Object.keys(result).length > 0 ? result : null;
}

module.exports = { sanitizeHud };
