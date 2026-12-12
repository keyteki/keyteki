import { useSyncExternalStore } from 'react';

// Typists send at most every couple of seconds, so this outlasts the gap between two of their notes
const showForMs = 4000;

let typing = [];
const timers = new Map();
const listeners = new Set();

const set = (next) => {
    typing = next;
    listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const typingStore = {
    note: (name) => {
        clearTimeout(timers.get(name));
        timers.set(
            name,
            setTimeout(() => typingStore.stop(name), showForMs)
        );
        if (!typing.includes(name)) {
            set([...typing, name]);
        }
    },
    stop: (name) => {
        clearTimeout(timers.get(name));
        timers.delete(name);
        if (typing.includes(name)) {
            set(typing.filter((other) => other !== name));
        }
    },
    reset: () => {
        timers.forEach((timer) => clearTimeout(timer));
        timers.clear();
        if (typing.length > 0) {
            set([]);
        }
    }
};

export const useTyping = () => useSyncExternalStore(subscribe, () => typing);
