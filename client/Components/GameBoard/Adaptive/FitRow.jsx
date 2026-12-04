import classNames from 'classnames';
import React, { useLayoutEffect, useRef, useState } from 'react';

import { boardRescaleEvent } from './useBoardLayout';

const minFit = 0.5;

// Shrinks what it holds, by its interface scale, until it fits the width it is given
const FitRow = ({ className, children, ...props }) => {
    const outerRef = useRef(null);
    const innerRef = useRef(null);
    const shownRef = useRef({ ui: null, fit: 1 });
    const [scale, setScale] = useState(null);
    const measureRef = useRef(null);

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) {
            return;
        }
        const measure = () => {
            const ui = parseFloat(getComputedStyle(outer).getPropertyValue('--ui-scale')) || 1;
            const current = shownRef.current;
            const shown = (current.ui ?? ui) * current.fit;
            // Measured at its own width, as it grows to fill the row when it fits
            inner.style.flexGrow = '0';
            const natural = (inner.getBoundingClientRect().width * ui) / shown;
            inner.style.flexGrow = '';
            const fit =
                natural > 0 ? Math.max(minFit, Math.min(1, outer.clientWidth / natural)) : 1;
            if (Math.abs(fit - current.fit) > 0.01 || current.ui !== ui) {
                shownRef.current = { ui, fit };
                setScale({ ui, fit });
            }
        };
        measureRef.current = measure;
        measure();
        document.fonts?.ready.then(() => measureRef.current?.());
        const observer = new ResizeObserver(measure);
        observer.observe(outer);
        observer.observe(inner);
        window.addEventListener(boardRescaleEvent, measure);
        return () => {
            measureRef.current = null;
            observer.disconnect();
            window.removeEventListener(boardRescaleEvent, measure);
        };
    }, []);

    // What it holds can widen without changing its own size, which an observer would see
    useLayoutEffect(() => {
        measureRef.current?.();
    });

    return (
        <div
            ref={outerRef}
            className={classNames('flex min-w-0 overflow-hidden', className)}
            {...props}
        >
            <div
                ref={innerRef}
                className='w-max shrink-0 grow'
                style={scale ? { '--ui-scale': String(scale.ui * scale.fit) } : undefined}
            >
                {children}
            </div>
        </div>
    );
};

export default FitRow;
