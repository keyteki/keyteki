import React, { useLayoutEffect, useRef } from 'react';

import { cardHoverStore, useHoveredCard } from './cardHoverStore';

const pointerGap = 16;
const edge = 8;

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

const placeBeside = (zoom, { x, y }) => {
    const { offsetWidth: width, offsetHeight: height } = zoom;
    const right = x + pointerGap;
    const left = right + width <= window.innerWidth - edge ? right : x - pointerGap - width;
    zoom.style.left = `${clamp(left, edge, window.innerWidth - width - edge)}px`;
    zoom.style.top = `${clamp(y - height / 2, edge, window.innerHeight - height - edge)}px`;
};

const CardZoom = () => {
    const card = useHoveredCard();
    const zoomRef = useRef(null);
    const follows = !!card && !cardHoverStore.isTouching() && card.zoomClass !== 'from-chat';

    useLayoutEffect(() => {
        const zoom = zoomRef.current;
        if (!follows || !zoom) {
            return;
        }

        let frame = 0;
        const place = () => placeBeside(zoom, cardHoverStore.pointer());
        const onMove = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(place);
        };
        place();
        window.addEventListener('mousemove', onMove, { passive: true });

        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('mousemove', onMove);
            zoom.style.left = '';
            zoom.style.top = '';
        };
    }, [card, follows]);

    if (!card) {
        return null;
    }

    return (
        <div
            ref={zoomRef}
            className={`card-zoom ${card.size} ${card.orientation} ${card.zoomClass || ''} ${
                follows ? 'at-pointer' : ''
            } shadow`}
        >
            {card.image}
        </div>
    );
};

export default CardZoom;
