import classNames from 'classnames';
import React from 'react';

import { Constants } from '../../constants';
import CardTiledList from './CardTiledList';
import Droppable from './Droppable';
import PopupContainer, { usePopupHost } from './PopupContainer';

const CardPilePopup = ({
    cardBack,
    cards,
    disableMouseOver,
    group,
    hasActiveHouse,
    houses,
    isMe,
    isSpectating,
    manualMode,
    onCardClick,
    onCloseClick,
    onMouseOut,
    onMouseOver,
    onTouchMove,
    playerName,
    popupLocation,
    popupMenu,
    size,
    source,
    storageName,
    title
}) => {
    const inSheet = usePopupHost() === 'sheet';
    let popup = null;
    let cardList = [];

    const listProps = {
        cardBack,
        disableMouseOver,
        manualMode,
        onCardClick,
        onCardMouseOut: onMouseOut,
        onCardMouseOver: onMouseOver,
        onTouchMove,
        hasActiveHouse,
        isMe,
        isSpectating,
        size,
        source
    };

    if (cards && cards.some((card) => card.group)) {
        const cardGroup = cards.reduce((grouping, card) => {
            (grouping[card.group] = grouping[card.group] || []).push(card);

            return grouping;
        }, {});
        const sortedKeys = Object.keys(cardGroup).sort();
        for (const key of sortedKeys) {
            cardList.push(
                <CardTiledList cards={cardGroup[key]} key={key} title={key} {...listProps} />
            );
        }
    } else {
        cardList = <CardTiledList cards={cards} {...listProps} />;
    }

    const popupClass = classNames('card-pile-popup', {
        'our-side': popupLocation === 'bottom',
        [size]: true
    });

    const innerClass = classNames('inner', {
        [size]: true,
        [source]: true
    });
    let linkIndex = 0;

    const popupMenuToRender = popupMenu && (
        <div>
            {popupMenu.map((menuItem) => {
                return (
                    <button
                        type='button'
                        className='mb-2 mr-2 inline-flex items-center rounded-md border border-border/70 bg-surface-secondary/55 px-2.5 py-1.5 text-xs text-foreground transition hover:bg-surface-secondary/75'
                        key={linkIndex++}
                        onClick={() => {
                            menuItem.handler && menuItem.handler();

                            onCloseClick();
                        }}
                    >
                        {menuItem.text}
                    </button>
                );
            })}
        </div>
    );

    let popupTitle = title;
    const titleText = playerName ? `${title} • ${playerName}` : title;
    const allFacedown = cards && cards.every((card) => card.facedown);
    if (houses && houses.length > 0 && cards && !allFacedown) {
        const cardHouse = (card) => {
            // maverick/anomaly are a house name when set from the deck list, but
            // boolean true on live game summaries — fall back to printedHouse in
            // that case so the card is still counted.
            if (typeof card.maverick === 'string') {
                return card.maverick;
            }
            if (typeof card.anomaly === 'string') {
                return card.anomaly;
            }
            return card.printedHouse;
        };
        const counts = [...houses].sort().map((house) => ({
            house,
            count: cards.filter((card) => !card.facedown && cardHouse(card) === house).length
        }));

        popupTitle = (
            <span className='inline-flex items-center gap-2'>
                <span>{titleText}</span>
                {counts.map(({ house, count }) => (
                    <span key={house} className='inline-flex items-center gap-0.5'>
                        <img
                            src={Constants.IdBackHousePaths[house]}
                            alt={house}
                            draggable={false}
                            className='inline-block h-4 w-4'
                        />
                        <span className='text-sm'>{count}</span>
                    </span>
                ))}
            </span>
        );
    } else {
        popupTitle = titleText;
    }

    popup = (
        <PopupContainer
            size={size}
            title={inSheet ? title : popupTitle}
            name={source}
            storageName={storageName}
            onCloseClick={onCloseClick}
            side={popupLocation}
            playerName={playerName}
            group={group}
        >
            <Droppable source={source}>
                <div className={popupClass} onClick={(event) => event.stopPropagation()}>
                    {inSheet && typeof popupTitle !== 'string' && (
                        <div className='mb-1 flex justify-center text-sm'>{popupTitle}</div>
                    )}
                    {popupMenuToRender}
                    <div className={innerClass}>{cardList}</div>
                </div>
            </Droppable>
        </PopupContainer>
    );

    return popup;
};

export default CardPilePopup;
