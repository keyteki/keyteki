import { useCallback, useRef, useState } from 'react';

export const useShownWidth = () => {
    const [width, setWidth] = useState(null);
    const observer = useRef(null);

    const observe = useCallback((node) => {
        observer.current?.disconnect();
        observer.current = null;
        if (!node) {
            return;
        }
        if (typeof ResizeObserver === 'undefined') {
            setWidth(0);
            return;
        }
        observer.current = new ResizeObserver(() => setWidth(Math.round(node.clientWidth)));
        observer.current.observe(node);
    }, []);

    return [observe, width];
};
