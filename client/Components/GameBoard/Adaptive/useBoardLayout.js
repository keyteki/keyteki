import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';

import { boardLayoutStore } from '../../../boardLayoutStore';
import { holdFlip } from '../../../flip';
import {
    classifyLayout,
    computeScales,
    promptRoomOf,
    settleScale,
    showsTide,
    stackPeeks,
    stripExtraUnits,
    widestRowUnits
} from './adaptiveScale';

const LayoutContext = createContext('wide');
export const LayoutProvider = LayoutContext.Provider;
export const useLayoutMode = () => useContext(LayoutContext);

export const boardRescaleEvent = 'boardrescale';
const rescaleHold = 400;
const properties = ['--card-fit', '--pile-fit', '--hand-fit'];

export const isTextEntry = (element) =>
    !!element?.matches?.(
        'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"]), textarea, [contenteditable=""], [contenteditable="true"]'
    );

const apply = (values) => {
    const root = document.documentElement;
    let changed = false;
    for (const [property, value] of Object.entries(values)) {
        const text = String(value);
        changed = changed || root.style.getPropertyValue(property) !== text;
        root.style.setProperty(property, text);
    }
    if (changed) {
        holdFlip(rescaleHold);
        window.dispatchEvent(new Event(boardRescaleEvent));
    }
};

export const useBoardLayout = ({ containerRef, fitRef, players, cardScale, halfSize }) => {
    const [mode, setMode] = useState(null);
    const widestRow = widestRowUnits(players, halfSize);
    const contentRef = useRef(null);
    const stripExtra = stripExtraUnits(players);
    const tide = showsTide(players);
    const stackRows = stackPeeks(players);
    const stackLine = stackPeeks(players, true);
    contentRef.current = {
        widestRow,
        cardScale,
        halfSize,
        stripExtra,
        tide,
        stacks: { rows: stackRows, line: stackLine }
    };
    const updateRef = useRef(null);

    useLayoutEffect(() => {
        const container = containerRef.current;
        const area = fitRef.current;
        const root = document.documentElement;
        let current = null;
        let measured = null;
        let settled = {};
        let frozen = isTextEntry(document.activeElement);
        let frame = 0;
        let disposed = false;

        const update = () => {
            if (disposed || !container || !area || (frozen && measured)) {
                return;
            }
            const next = classifyLayout(
                { width: container.clientWidth, height: container.clientHeight },
                current
            );
            const size = { width: area.clientWidth, height: area.clientHeight };
            const content = contentRef.current;
            const key = JSON.stringify({ next, ...size, ...content, widestRow: undefined });
            if (key !== measured) {
                settled = {};
            }
            current = next;
            measured = key;

            const rem = parseFloat(getComputedStyle(root).fontSize) || 16;
            const fitted = computeScales({
                mode: next,
                ...size,
                ...content,
                promptRoom: promptRoomOf(next, window.innerWidth, rem)
            });
            for (const name of ['card', 'pile', 'hand']) {
                settled[name] = settleScale(settled[name], fitted[name]);
            }
            apply({
                '--card-fit': settled.card,
                '--pile-fit': settled.pile,
                '--hand-fit': settled.hand
            });
            root.dataset.boardLayout = next;
            boardLayoutStore.set(next);
            setMode(next);
        };

        const schedule = () => {
            if (disposed) {
                return;
            }
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(update);
        };
        updateRef.current = schedule;

        const onFocusIn = (event) => {
            frozen = isTextEntry(event.target);
        };
        const onFocusOut = () => {
            // Focus moving straight to another text box keeps the board frozen
            requestAnimationFrame(() => {
                frozen = isTextEntry(document.activeElement);
                if (!frozen) {
                    schedule();
                }
            });
        };

        update();
        const observer = container ? new ResizeObserver(schedule) : null;
        observer?.observe(container);
        if (area) {
            observer?.observe(area);
        }
        window.addEventListener('resize', schedule);
        document.addEventListener('focusin', onFocusIn);
        document.addEventListener('focusout', onFocusOut);

        return () => {
            // Leaving the board blurs what was focused, and a focusout's frame can land after this
            disposed = true;
            cancelAnimationFrame(frame);
            updateRef.current = null;
            observer?.disconnect();
            window.removeEventListener('resize', schedule);
            document.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('focusout', onFocusOut);
            properties.forEach((property) => root.style.removeProperty(property));
            delete root.dataset.boardLayout;
            boardLayoutStore.set(null);
        };
    }, [containerRef, fitRef]);

    useLayoutEffect(() => {
        updateRef.current?.();
    }, [widestRow, cardScale, halfSize, stripExtra, tide, stackRows, stackLine]);

    return mode ?? 'wide';
};
