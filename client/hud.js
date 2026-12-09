import { useMemo } from 'react';
import { useSelector } from 'react-redux';

export const hudRanges = {
    cards: { min: 0.5, max: 2 },
    interface: { min: 0.7, max: 1.6 }
};

export const defaultHud = {
    cards: 1,
    interface: 1,
    animations: true,
    overlays: true,
    keyboardShortcuts: true
};

const oldCardSizes = { small: 0.8, normal: 1, large: 1.2, 'x-large': 1.4 };
const oldInterfaceSizes = { small: 0.85, normal: 1, large: 1.2 };

const stored = (key) => {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
};

// What this device was set to before the board settings were kept on the account
const fromBefore = (settings) => {
    const before = {};
    const cards = oldCardSizes[settings?.cardSize];
    if (cards) {
        before.cards = cards;
    }
    const size = oldInterfaceSizes[stored('keyteki-interface-size')];
    if (size) {
        before.interface = size;
    }
    if (stored('keyteki-animations') === 'off') {
        before.animations = false;
    }
    if (stored('keyteki-overlays') === 'off') {
        before.overlays = false;
    }
    return before;
};

const clamp = (value, { min, max }) => Math.min(max, Math.max(min, value));

export const normalizeHud = (settings) => {
    const hud = { ...defaultHud, ...fromBefore(settings) };
    const saved = settings?.hud ?? {};
    for (const key of Object.keys(defaultHud)) {
        const value = saved[key];
        if (hudRanges[key] && typeof value === 'number' && Number.isFinite(value)) {
            hud[key] = clamp(value, hudRanges[key]);
        } else if (!hudRanges[key] && typeof value === 'boolean') {
            hud[key] = value;
        }
    }
    return hud;
};

export const useHud = () => {
    const settings = useSelector((state) => state.account.user?.settings);
    return useMemo(() => normalizeHud(settings), [settings]);
};

export const useAnimations = () => useHud().animations;
export const useOverlays = () => useHud().overlays;
