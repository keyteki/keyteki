import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const CarriedCard = ({ surface, start, grab, dropped }) => {
    const ref = useRef(null);
    const held = useRef(false);
    held.current = !!dropped;

    useLayoutEffect(() => {
        const element = ref.current;
        const copy = surface.cloneNode(true);
        copy.style.margin = '0';
        // A cloned canvas starts blank, and in-play cards are drawn on one
        const canvases = surface.querySelectorAll('canvas');
        copy.querySelectorAll('canvas').forEach((canvas, index) => {
            canvas.getContext('2d')?.drawImage(canvases[index], 0, 0);
        });
        element.append(copy);

        const place = (x, y) => {
            if (held.current) {
                return;
            }
            element.style.translate = `${x - grab.x}px ${y - grab.y}px`;
        };
        place(start.x, start.y);

        // dnd-kit's drag delta also counts the board scrolling under the card, so follow the pointer itself
        const onMove = (event) => place(event.clientX, event.clientY);
        const onTouch = (event) => {
            const touch = event.touches[0];
            if (touch) {
                place(touch.clientX, touch.clientY);
            }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('touchmove', onTouch, { passive: true });

        return () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('touchmove', onTouch);
            // A card dropped on a pile flies into it as this copy, which is then no longer here
            if (copy.parentElement === element) {
                copy.remove();
            }
        };
    }, [surface, start, grab]);

    return createPortal(
        <div
            ref={ref}
            data-carried=''
            className='pointer-events-none fixed left-0 top-0 z-1000 drop-shadow-[0_14px_22px_rgba(0,0,0,0.5)]'
            style={{ width: grab.width, height: grab.height, scale: '1.05' }}
        />,
        document.body
    );
};

export default CarriedCard;
