import React from 'react';

import CardPileLink from './CardPileLink';
import Droppable from './Droppable';
import { useTranslation } from 'react-i18next';

const DrawDeck = (props) => {
    const { t } = useTranslation();

    const { cards, isMe, onPopupChange, onShuffleClick, showDeck, spectating } = props;

    let drawDeckPopupMenu = showDeck
        ? [{ text: 'Close and Shuffle', handler: () => onShuffleClick && onShuffleClick() }]
        : null;

    let hasCards = cards?.length !== 0;

    let drawDeck = (
        <CardPileLink
            {...props}
            className='draw'
            disablePopup={!hasCards && (spectating || !isMe)}
            hiddenTopCard
            onPopupChange={(event) =>
                onPopupChange && !event.visible && onPopupChange({ visible: false })
            }
            popupMenu={drawDeckPopupMenu}
            source='deck'
            cards={cards}
            title={t('Draw')}
        />
    );

    return isMe ? <Droppable source='deck'>{drawDeck}</Droppable> : drawDeck;
};

export default DrawDeck;
