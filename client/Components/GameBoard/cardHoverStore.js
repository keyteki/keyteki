import { useSyncExternalStore } from 'react';

const jitter = 6;
const pollMs = 50;
const giveUpMs = 10000;

let card = null;
let pointer = { x: 0, y: 0 };
let pendingClear = null;
let suppressed = false;
let touching = false;
let holding = false;
let shownFrom = null;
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

// A touch shows a card only while it is held: the mouse events a browser makes up after a tap are ignored
export const cardHoverStore = {
    show: (next) => {
        if (next?.image && !suppressed && (!touching || holding)) {
            cancelClear();
            set(next);
        }
    },
    setTouching: (value) => {
        touching = value;
    },
    isTouching: () => touching,
    pointer: () => pointer,
    // Shows what is under the element as it is now, by the mouseover its handlers listen for
    showFrom: (element, held = holding) => {
        const was = holding;
        holding = held;
        shownFrom = element;
        element?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        holding = was;
    },
    hideFrom: (element) => {
        element?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    },
    setHolding: (value) => {
        holding = value;
    },
    isShowing: () => !!card,
    refresh: () => {
        if (card && shownFrom?.isConnected) {
            cardHoverStore.showFrom(shownFrom);
        }
    },
    noteHovered: (element) => {
        shownFrom = element;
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
