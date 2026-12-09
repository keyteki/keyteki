import { useLayoutEffect } from 'react';

// Sets --shrink on the box to the most its text can be scaled by and still fit each target's width
export const useShrinkToFit = (ref, { selector, least = 0.6, key } = {}) => {
    useLayoutEffect(() => {
        const box = ref.current;
        if (!box) {
            return;
        }
        const measure = () => {
            box.style.setProperty('--shrink', '1');
            const targets = selector ? [...box.querySelectorAll(selector)] : [box];
            const ratio = Math.min(
                1,
                ...targets
                    .filter((target) => target.scrollWidth > 0)
                    .map((target) => target.clientWidth / target.scrollWidth)
            );
            let shrink = Math.max(least, Math.floor(ratio * 100) / 100);
            box.style.setProperty('--shrink', String(shrink));
            // Padding and icons don't scale with the text, so the first guess can be a little over
            while (
                shrink > least &&
                targets.some((target) => target.scrollWidth > target.clientWidth)
            ) {
                shrink = Math.max(least, Math.round((shrink - 0.02) * 100) / 100);
                box.style.setProperty('--shrink', String(shrink));
            }
        };
        measure();
        document.fonts?.ready.then(measure);
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        return () => observer.disconnect();
    }, [ref, selector, least, key]);
};
