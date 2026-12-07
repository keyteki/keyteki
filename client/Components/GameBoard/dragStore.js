import { useSyncExternalStore } from 'react';

import { cardHoverStore } from './cardHoverStore';
import { canDrop } from './dropTargets';

const idle = { uuid: null, drag: null };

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
    start: (drag) => {
        cardHoverStore.suppress(true);
        document.documentElement.dataset.dragging = '';
        change({ uuid: drag.card.uuid, drag });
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

export const useCanDragTo = (target) =>
    useSyncExternalStore(subscribe, () => !!state.drag && canDrop({ ...state.drag, target }));
