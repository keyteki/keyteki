import { useSyncExternalStore } from 'react';

const changeEvents = ['fullscreenchange', 'webkitfullscreenchange'];

export const canFullscreen = () =>
    typeof document !== 'undefined' &&
    !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

export const toggleFullscreen = () => {
    const page = document.documentElement;
    const request = isFullscreen()
        ? (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document)
        : (page.requestFullscreen ?? page.webkitRequestFullscreen)?.call(page);
    Promise.resolve(request).catch(() => {});
};

const subscribe = (listener) => {
    changeEvents.forEach((name) => document.addEventListener(name, listener));
    return () => changeEvents.forEach((name) => document.removeEventListener(name, listener));
};

export const useFullscreen = () => useSyncExternalStore(subscribe, isFullscreen, () => false);
