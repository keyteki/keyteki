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

let navbarOpen = { gameMenu: false, navMenu: false };
const navbarListeners = new Set();

const subscribeNavbar = (listener) => {
    navbarListeners.add(listener);
    return () => navbarListeners.delete(listener);
};

export const boardNavbarStore = {
    set(key, open) {
        if (navbarOpen[key] === open) {
            return;
        }
        navbarOpen = { ...navbarOpen, [key]: open };
        navbarListeners.forEach((listener) => listener());
    },
    get: () => navbarOpen
};

export const useBoardNavbar = () => useSyncExternalStore(subscribeNavbar, boardNavbarStore.get);

export const navbarMenuOpen = (open) =>
    Object.entries(open).some(([key, isOpen]) => key !== 'gameMenu' && isOpen);
