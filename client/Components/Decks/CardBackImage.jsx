import React, { useCallback, useEffect, useRef } from 'react';
import * as fabricModule from 'fabric';

const fabric = fabricModule.fabric ?? fabricModule.default ?? fabricModule;
import { useShownWidth } from '../GameBoard/useShownWidth';
import { buildCardBack } from '../../archonMaker';

const CardBackImage = ({ className = 'block h-full w-full', deck, showDeckName = true, size }) => {
    const fabricRef = useRef();
    const [observeWidth, shownWidth] = useShownWidth();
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
                await buildCardBack(canvas, deck, size, showDeckName, shownWidth, () => current);
            } catch {
                // ignore
            }
        })();
        return () => {
            current = false;
        };
    }, [deck?.name, deck?.uuid, showDeckName, size, deck, shownWidth]);

    return <canvas className={className} ref={setCanvasRef} />;
};

export default CardBackImage;
