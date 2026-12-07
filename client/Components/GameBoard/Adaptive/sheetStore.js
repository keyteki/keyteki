import { useSyncExternalStore } from 'react';

let state = { sheets: {}, piles: [], contentNodes: {} };
const listeners = new Set();

const change = (next) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
};

const pileOrder = ['deck', 'discard', 'archives', 'purged'];

const keyShowing = (id) => Object.keys(state.sheets).find((key) => state.sheets[key].id === id);

export const slideTime = 220;

export const sheetStore = {
    show(sheet) {
        const previous = state.sheets[sheet.key];
        change({ sheets: { ...state.sheets, [sheet.key]: sheet } });
        if (previous && previous.id !== sheet.id) {
            previous.close();
        }
    },
    update(id, details) {
        const key = keyShowing(id);
        const current = key && state.sheets[key];
        if (current && Object.keys(details).some((name) => current[name] !== details[name])) {
            change({ sheets: { ...state.sheets, [key]: { ...current, ...details } } });
        }
    },
    hide(id) {
        const key = keyShowing(id);
        if (key) {
            const { [key]: gone, ...rest } = state.sheets; // eslint-disable-line no-unused-vars
            change({ sheets: rest });
        }
    },
    setContentNode(key, node) {
        if (node !== (state.contentNodes[key] ?? null)) {
            const { [key]: gone, ...rest } = state.contentNodes; // eslint-disable-line no-unused-vars
            change({ contentNodes: node ? { ...rest, [key]: node } : rest });
        }
    },
    register(pile) {
        change({ piles: [...state.piles.filter((entry) => entry.id !== pile.id), pile] });
        return () => {
            if (state.piles.includes(pile)) {
                change({ piles: state.piles.filter((entry) => entry !== pile) });
            }
        };
    }
};

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const useSheetState = () => useSyncExternalStore(subscribe, () => state);

export const pilesOf = (piles, player, group) =>
    piles
        .filter((pile) => pile.player === player && pile.group === group)
        .sort((a, b) => pileOrder.indexOf(a.source) - pileOrder.indexOf(b.source));
