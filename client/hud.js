import { useSyncExternalStore } from 'react';

const StorageKey = 'keyteki-interface-size';
const listeners = new Set();

export const InterfaceSizes = { small: 0.85, normal: 1, large: 1.2 };

export const interfaceScaleOf = (size) => InterfaceSizes[size] ?? 1;

export const getInterfaceSize = () => {
    const stored = window.localStorage.getItem(StorageKey);

    return Object.hasOwn(InterfaceSizes, stored) ? stored : 'normal';
};

export const setInterfaceSize = (size) => {
    if (size === 'normal' || !Object.hasOwn(InterfaceSizes, size)) {
        window.localStorage.removeItem(StorageKey);
    } else {
        window.localStorage.setItem(StorageKey, size);
    }

    listeners.forEach((listener) => listener());
};

export const subscribeToInterfaceSize = (listener) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
};

export const useInterfaceSize = () =>
    useSyncExternalStore(subscribeToInterfaceSize, getInterfaceSize);
