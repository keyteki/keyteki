import React from 'react';

import CardPileLink from './CardPileLink';
import Droppable from './Droppable';
import { useTranslation } from 'react-i18next';

const DrawDeck = (props) => {
    const { t } = useTranslation();

    const { cards, isMe, spectating } = props;

    const hasCards = cards?.length !== 0;

    const drawDeck = (
        <CardPileLink
            {...props}
            className='draw'
            disablePopup={!hasCards && (spectating || !isMe)}
            hiddenTopCard
            source='deck'
            cards={cards}
            title={t('Draw')}
        />
    );

    return isMe ? <Droppable source='deck'>{drawDeck}</Droppable> : drawDeck;
};

export default DrawDeck;
