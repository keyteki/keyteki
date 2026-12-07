import { useSyncExternalStore } from 'react';

import { cardHoverStore } from './cardHoverStore';

const idle = { uuid: null };

let state = idle;
const listeners = new Set();

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const change = (next) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
};

export const dragStore = {
    start: (uuid) => {
        cardHoverStore.suppress(true);
        document.documentElement.dataset.dragging = '';
        change({ uuid });
    },
    finish: () => {
        cardHoverStore.suppress(false);
        delete document.documentElement.dataset.dragging;
        change(idle);
    },
    getState: () => state
};

export const useIsCarried = (uuid) =>
    useSyncExternalStore(subscribe, () => !!uuid && state.uuid === uuid);

export const useIsDragging = () => useSyncExternalStore(subscribe, () => !!state.uuid);
