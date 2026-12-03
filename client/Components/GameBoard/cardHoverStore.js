import { useSyncExternalStore } from 'react';

const jitter = 6;
const pollMs = 50;
const giveUpMs = 10000;

let card = null;
let pointer = { x: 0, y: 0 };
let pendingClear = null;
let suppressed = false;
const listeners = new Set();

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const set = (next) => {
    if (next !== card) {
        card = next;
        listeners.forEach((listener) => listener());
    }
};

const cancelClear = () => {
    clearTimeout(pendingClear);
    pendingClear = null;
};

if (typeof window !== 'undefined') {
    window.addEventListener(
        'mousemove',
        (event) => {
            pointer = { x: event.clientX, y: event.clientY };
        },
        { passive: true }
    );
}

export const cardHoverStore = {
    show: (next) => {
        if (next?.image && !suppressed) {
            cancelClear();
            set(next);
        }
    },
    suppress: (value) => {
        suppressed = value;
        if (value) {
            cancelClear();
            set(null);
        }
    },
    clear: () => {
        cancelClear();
        set(null);
    },
    // New chat messages can scroll the log under a still pointer, which fires a mouseout, so wait for it to move
    clearOnceMoved: () => {
        cancelClear();
        const start = pointer;
        const deadline = Date.now() + giveUpMs;
        const check = () => {
            if (
                Math.hypot(pointer.x - start.x, pointer.y - start.y) > jitter ||
                Date.now() >= deadline
            ) {
                pendingClear = null;
                set(null);
            } else {
                pendingClear = setTimeout(check, pollMs);
            }
        };
        pendingClear = setTimeout(check, pollMs);
    }
};

export const useHoveredCard = () => useSyncExternalStore(subscribe, () => card);
