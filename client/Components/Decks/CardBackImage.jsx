import React, { useCallback, useEffect, useRef } from 'react';
import { useShownWidth } from '../GameBoard/useShownWidth';
import { buildCardBack } from '../../archonMaker';

const CardBackImage = ({ className = 'block h-full w-full', deck, showDeckName = true }) => {
    const canvasRef = useRef(null);
    const [observeWidth, shownWidth] = useShownWidth();
    const setCanvasRef = useCallback(
        (node) => {
            canvasRef.current = node;
            observeWidth(node);
        },
        [observeWidth]
    );

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !deck || shownWidth === null) {
            return;
        }

        let current = true;
        buildCardBack(canvas, deck, showDeckName, shownWidth, () => current).catch(() => {});
        return () => {
            current = false;
        };
    }, [deck, showDeckName, shownWidth]);

    return <canvas className={className} ref={setCanvasRef} />;
};

export default CardBackImage;
