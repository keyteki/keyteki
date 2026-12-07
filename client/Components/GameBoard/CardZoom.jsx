import React from 'react';

import { useHoveredCard } from './cardHoverStore';

const CardZoom = () => {
    const card = useHoveredCard();
    if (!card) {
        return null;
    }

    return (
        <div
            className={`card-zoom ${card.size} ${card.orientation} ${card.zoomClass || ''} shadow`}
        >
            {card.image}
        </div>
    );
};

export default CardZoom;
