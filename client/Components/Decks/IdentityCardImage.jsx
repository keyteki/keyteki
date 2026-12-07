import React, { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useShownWidth } from '../GameBoard/useShownWidth';
import { buildDeckList } from '../../archonMaker';

/**
 * @typedef IdentityCardProps
 * @property {import('./DeckList').Deck} deck
 */

/**
 * @param {IdentityCardProps} props
 */
const IdentityCardImage = ({ deck, showAccolades = true }) => {
    const canvasRef = useRef(null);
    const [observeWidth, shownWidth] = useShownWidth();
    const { t, i18n } = useTranslation();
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
        buildDeckList(
            canvas,
            deck,
            i18n.language,
            t,
            showAccolades,
            shownWidth,
            () => current
        ).catch(() => {});
        return () => {
            current = false;
        };
    }, [deck, i18n.language, t, showAccolades, shownWidth]);

    return <canvas className='h-full w-full' ref={setCanvasRef} />;
};

export default IdentityCardImage;
