import { useLayoutEffect } from 'react';

import { isTextEntry } from './useBoardLayout';

export const useAdaptivePage = () => {
    useLayoutEffect(() => {
        const meta = document.querySelector('meta[name="viewport"]');
        const viewport = meta?.getAttribute('content');
        // The keyboard covers the page rather than shrinking it, so the board keeps its size while the chat is typed in
        meta?.setAttribute(
            'content',
            `${viewport}, viewport-fit=cover, interactive-widget=resizes-visual`
        );

        // The page never scrolls under the board, which a touch-drag on the board would otherwise do
        const html = document.documentElement;
        const body = document.body;
        const locked = ['overscrollBehavior', 'overflow', 'height'];
        const saved = [html, body].map((el) => locked.map((key) => el.style[key]));
        for (const el of [html, body]) {
            el.style.overscrollBehavior = 'none';
            el.style.overflow = 'hidden';
            el.style.height = '100%';
        }
        // Except while something is typed into: the browser may scroll to keep the field above the keyboard
        const settle = () => {
            if (!isTextEntry(document.activeElement)) {
                window.scrollTo(0, 0);
            }
        };
        document.addEventListener('focusout', settle);

        return () => {
            document.removeEventListener('focusout', settle);
            if (viewport !== null && viewport !== undefined) {
                meta?.setAttribute('content', viewport);
            }
            [html, body].forEach((el, index) =>
                locked.forEach((key, at) => {
                    el.style[key] = saved[index][at];
                })
            );
        };
    }, []);
};
