import { useSyncExternalStore } from 'react';

let mode = null;
const listeners = new Set();

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const boardLayoutStore = {
    set(next) {
        if (next === mode) {
            return;
        }
        mode = next;
        listeners.forEach((listener) => listener());
    },
    get: () => mode
};

export const useBoardLayoutMode = () => useSyncExternalStore(subscribe, boardLayoutStore.get);
