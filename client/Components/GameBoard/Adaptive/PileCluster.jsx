import { faBoxArchive, faFire, faLayerGroup, faTrash } from '@fortawesome/free-solid-svg-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';

import CardPileLink from '../CardPileLink';
import DrawDeck from '../DrawDeck';
import Droppable from '../Droppable';
import { useCanDragTo } from '../dragStore';

const PileCluster = ({
    player,
    isMe,
    pileProps,
    onDrawPopupChange,
    onShuffleClick,
    promptedPiles
}) => {
    const { t } = useTranslation();
    const canPurge = useCanDragTo('purged');
    const piles = player.cardPiles;
    const prompted = (location) =>
        promptedPiles?.some(
            (pile) =>
                pile.location === location &&
                (pile.controller === (isMe ? 'self' : 'opponent') || pile.controller === 'any')
        ) || false;
    const droppable = (source, child) =>
        isMe ? (
            <Droppable source={source} className='self-start'>
                {child}
            </Droppable>
        ) : (
            child
        );
    const pile = (source, cards, title, icon) =>
        droppable(
            source,
            <CardPileLink
                {...pileProps}
                variant='stack'
                cards={cards}
                className={source}
                icon={icon}
                title={title}
                source={source}
                isPromptTarget={prompted(source)}
            />
        );

    return (
        <div className='flex items-start gap-1.5' data-pile-cluster=''>
            <DrawDeck
                {...pileProps}
                variant='stack'
                icon={faLayerGroup}
                className='draw'
                cardCount={player.numDeckCards}
                cards={piles.deck}
                isMe={isMe}
                numDeckCards={player.numDeckCards}
                onPopupChange={onDrawPopupChange}
                onShuffleClick={onShuffleClick}
            />
            {pile('discard', piles.discard, t('Discard'), faTrash)}
            {pile('archives', piles.archives, t('Archives'), faBoxArchive)}
            {(piles.purged?.length > 0 || (isMe && canPurge)) &&
                pile('purged', piles.purged, t('Purged'), faFire)}
        </div>
    );
};

export default PileCluster;
