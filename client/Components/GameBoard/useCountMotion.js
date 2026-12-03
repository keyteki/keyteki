import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { firstSight, hold, release, remember } from '../../counterMemory';
import { motionOff } from '../../flip';

const countUpStep = 130;

const pop = (el) =>
    el.animate([{ scale: 1 }, { scale: 1.35, offset: 0.35 }, { scale: 1 }], {
        duration: 300,
        easing: 'ease-out'
    });

const changeClass =
    'pointer-events-none fixed z-1000 -translate-x-1/2 whitespace-nowrap rounded-full border border-black/60 bg-black/80 px-[0.4em] py-[0.05em] text-sm font-extrabold leading-[1.2] shadow-[0_2px_6px_rgba(0,0,0,0.8)]';

// Shown on the page itself, as the player bars clip what goes outside them
const floatChange = (el, change) => {
    const counter = el.getBoundingClientRect();
    const delta = document.createElement('span');
    delta.textContent = change > 0 ? `+${change}` : `${change}`;
    delta.className = changeClass;
    Object.assign(delta.style, {
        left: `${counter.left + counter.width / 2}px`,
        top: `${counter.top}px`,
        color: change > 0 ? 'var(--brand)' : 'var(--danger)'
    });
    document.body.append(delta);
    const float = delta.animate(
        [
            { opacity: 0, translate: '0 10%', scale: 0.6 },
            { opacity: 1, translate: '0 -70%', scale: 1.2, offset: 0.18 },
            { opacity: 1, translate: '0 -95%', scale: 1, offset: 0.7 },
            { opacity: 0, translate: '0 -150%', scale: 1 }
        ],
        { duration: 1400, easing: 'ease-out' }
    );
    float.onfinish = float.oncancel = () => delta.remove();
};

// A counter pops when it changes, and one that appears once the board is up counts up to its value
export const useCountMotion = (id, value, { countsUp = true, showsChange = false } = {}) => {
    const ref = useRef(null);
    const [start] = useState(() => firstSight(id, value, countsUp));
    const [shown, setShown] = useState(() => (motionOff() ? value : start.shown));
    const previous = useRef(start.previous);
    const placing = useRef(!!start.placed);

    useEffect(() => {
        hold(id);
        return () => release(id);
    }, [id]);

    useLayoutEffect(() => {
        const before = previous.current;
        const placed = placing.current;
        placing.current = false;
        previous.current = value;
        remember(id, value);
        const el = ref.current;

        if (!el || motionOff()) {
            setShown(value);
            return;
        }

        if (placed) {
            pop(el);
            if (typeof value !== 'number' || start.shown >= value) {
                return;
            }
            let count = start.shown;
            const timer = setInterval(() => {
                count += 1;
                setShown(count);
                pop(el);
                if (count >= value) {
                    clearInterval(timer);
                }
            }, countUpStep);
            return () => clearInterval(timer);
        }

        setShown(value);
        if (before === value) {
            return;
        }
        pop(el);
        const change = Number(value) - Number(before);
        if (showsChange && Number.isFinite(change) && change !== 0) {
            floatChange(el, change);
        }
    }, [id, value, start, showsChange]);

    return { ref, shown };
};
