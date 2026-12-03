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

const AnimationsKey = 'keyteki-animations';
const animationListeners = new Set();

export const getAnimations = () => window.localStorage.getItem(AnimationsKey) !== 'off';

export const setAnimations = (enabled) => {
    if (enabled) {
        window.localStorage.removeItem(AnimationsKey);
    } else {
        window.localStorage.setItem(AnimationsKey, 'off');
    }

    animationListeners.forEach((listener) => listener());
};

const subscribeToAnimations = (listener) => {
    animationListeners.add(listener);

    return () => animationListeners.delete(listener);
};

export const useAnimations = () => useSyncExternalStore(subscribeToAnimations, getAnimations);

const OverlaysKey = 'keyteki-overlays';
const overlayListeners = new Set();

export const getOverlays = () => window.localStorage.getItem(OverlaysKey) !== 'off';

export const setOverlays = (enabled) => {
    if (enabled) {
        window.localStorage.removeItem(OverlaysKey);
    } else {
        window.localStorage.setItem(OverlaysKey, 'off');
    }

    overlayListeners.forEach((listener) => listener());
};

const subscribeToOverlays = (listener) => {
    overlayListeners.add(listener);

    return () => overlayListeners.delete(listener);
};

export const useOverlays = () => useSyncExternalStore(subscribeToOverlays, getOverlays);
