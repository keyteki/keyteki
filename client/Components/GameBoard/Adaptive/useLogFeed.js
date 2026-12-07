import { useCallback, useEffect, useReducer, useRef } from 'react';
import { isChatMessage } from '../chatMessages';

export const logTiming = {
    queuedShow: 1500,
    aloneShow: 4000,
    aloneAfterScroll: 1000,
    scrollSpeed: 45,
    scrollPause: 700,
    queuedScrollSpeed: 80,
    queuedScrollPause: 250,
    fade: 300
};

const initial = { current: null, queue: [] };

const separators = ['endofturn', 'phasestart', 'startofturn'];
const isTurnMarker = (message) => separators.includes(message?.message?.alert?.type);

const reducer = (state, action) => {
    switch (action.type) {
        case 'add':
            return { ...state, queue: [...state.queue, ...action.messages] };
        case 'next':
            return state.queue.length > 0
                ? {
                      current: { message: state.queue[0], shownAt: action.now, id: action.id },
                      queue: state.queue.slice(1)
                  }
                : { current: null, queue: [] };
        case 'hold':
            return state.current?.id === action.id && state.current.hold !== action.time
                ? { ...state, current: { ...state.current, hold: action.time } }
                : state;
        case 'clear':
            return initial;
        default:
            return state;
    }
};

export const useLogFeed = (messages, { enabled = true } = {}) => {
    const [state, dispatch] = useReducer(reducer, initial);
    const seen = useRef(messages?.length ?? 0);
    const nextId = useRef(0);

    useEffect(() => {
        const all = messages || [];
        if (all.length < seen.current) {
            seen.current = all.length;
            return;
        }
        const added = all
            .slice(seen.current)
            .filter((message) => !isChatMessage(message) && !isTurnMarker(message));
        seen.current = all.length;
        if (enabled && added.length > 0) {
            dispatch({ type: 'add', messages: added });
        }
    }, [messages, enabled]);

    useEffect(() => {
        if (!enabled) {
            dispatch({ type: 'clear' });
        }
    }, [enabled]);

    const { current, queue } = state;
    useEffect(() => {
        if (!current) {
            if (queue.length > 0) {
                dispatch({ type: 'next', now: Date.now(), id: nextId.current++ });
            }
            return;
        }
        const hold = current.hold ?? 0;
        const stay =
            queue.length > 0
                ? Math.max(logTiming.queuedShow, hold)
                : Math.max(logTiming.aloneShow, hold + logTiming.aloneAfterScroll);
        const wait = current.shownAt + stay - Date.now();
        const timer = setTimeout(
            () => dispatch({ type: 'next', now: Date.now(), id: nextId.current++ }),
            Math.max(0, wait)
        );
        return () => clearTimeout(timer);
    }, [current, queue.length]);

    const skip = useCallback(
        () => dispatch({ type: 'next', now: Date.now(), id: nextId.current++ }),
        []
    );
    const hold = useCallback((id, time) => dispatch({ type: 'hold', id, time }), []);
    return { current, queued: queue.length, skip, hold };
};
