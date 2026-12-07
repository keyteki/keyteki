import React, { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as fabricModule from 'fabric';

const fabric = fabricModule.fabric ?? fabricModule.default ?? fabricModule;

import { useShownWidth } from '../GameBoard/useShownWidth';
import { buildDeckList } from '../../archonMaker';

/**
 * @typedef IdentityCardProps
 * @property {import('./DeckList').Deck} deck
 */

/**
 * @param {IdentityCardProps} props
 */
const IdentityCardImage = ({ deck, size, showAccolades = true }) => {
    const fabricRef = useRef();
    const [observeWidth, shownWidth] = useShownWidth();
    const { t, i18n } = useTranslation();

    const setCanvasRef = useCallback(
        (node) => {
            observeWidth(node);
            if (!node) {
                if (fabricRef.current) {
                    fabricRef.current.dispose();
                    fabricRef.current = null;
                }
                return;
            }

            if (!fabricRef.current) {
                try {
                    fabricRef.current = new fabric.StaticCanvas(node, {
                        enableRetinaScaling: false
                    });
                    fabricRef.current.renderOnAddRemove = false;
                } catch {
                    fabricRef.current = null;
                }
            }
        },
        [observeWidth]
    );

    useEffect(() => {
        const canvas = fabricRef.current;
        if (!canvas || !deck || shownWidth === null) {
            return;
        }

        let current = true;
        canvas.clear();
        (async () => {
            try {
                await buildDeckList(
                    canvas,
                    deck,
                    i18n.language,
                    t,
                    size,
                    showAccolades,
                    shownWidth,
                    () => current
                );
            } catch {
                // ignore
            }
        })();
        return () => {
            current = false;
        };
    }, [deck?.uuid, i18n.language, t, size, showAccolades, deck, shownWidth]);

    return <canvas className='h-full w-full' ref={setCanvasRef} />;
};

export default IdentityCardImage;
