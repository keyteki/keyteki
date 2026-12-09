import { useSyncExternalStore } from 'react';

import { useAnimations } from './hud';

let media;
const reducedMotion = () => {
    if (!media) {
        media = window.matchMedia('(prefers-reduced-motion: reduce)');
    }
    return media;
};

const subscribe = (listener) => {
    reducedMotion().addEventListener('change', listener);
    return () => reducedMotion().removeEventListener('change', listener);
};

export const useBrowserReducedMotion = () =>
    useSyncExternalStore(
        subscribe,
        () => reducedMotion().matches,
        () => false
    );

export const isMotionEnabled = ({ animations, reducedMotion }) =>
    animations !== false && !reducedMotion;

export const useMotionEnabled = () => {
    const animations = useAnimations();
    const reducedMotion = useBrowserReducedMotion();

    return isMotionEnabled({ animations, reducedMotion });
};
