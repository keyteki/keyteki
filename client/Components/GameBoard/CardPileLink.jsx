import classNames from 'classnames';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import CardImage from './CardImage';
import CardPilePopup from './CardPilePopup';
import Icon from '../Icon';
import PileDepth, { pileRise } from './PileDepth';
import { useCountMotion } from './useCountMotion';
import { registerPile } from '../../flip';
import { sheetStore } from './Adaptive/sheetStore';
import { usePopupHost } from './PopupContainer';
import { useRenderCount } from '../../perf';

const CardPileLink = ({
    cardBack,
    cards,
    className,
    icon,
    closeOnClick,
    disableMouseOver,
    disablePopup,
    hasActiveHouse,
    houses,
    isMe,
    isPromptTarget,
    isSpectating,
    manualMode,
    numDeckCards,
    onCardClick,
    onMouseOut,
    onMouseOver,
    onPopupChange,
    onTouchMove,
    orientation = 'vertical',
    playerName,
    popupLocation = 'bottom',
    popupMenu,
    size,
    source,
    title,
    variant = 'link'
}) => {
    useRenderCount('CardPileLink');
    const [showPopup, setShowPopup] = useState(false);
    const pileRef = useRef(null);
    useLayoutEffect(
        () =>
            registerPile(`${playerName}:${source}`, {
                el: pileRef.current,
                source,
                owner: playerName,
                uuids: new Set((cards || []).map((card) => card.uuid))
            }),
        [cards, playerName, source]
    );
    const count = useCountMotion(
        `${playerName}:${source}`,
        source === 'deck' ? numDeckCards : cards.length
    );
    const [manualPopup, setManualPopup] = useState(false);
    const usesSheets = usePopupHost() === 'sheet';
    const openRef = useRef(null);
    const hasSelectable = !!cards?.some((card) => card.selectable);
    const total = source === 'deck' ? numDeckCards : cards.length;
    useEffect(() => {
        if (!usesSheets || disablePopup || !title) {
            return;
        }
        return sheetStore.register({
            id: `${playerName}:${source}`,
            player: playerName,
            side: popupLocation,
            source,
            title,
            count: total,
            selectable: hasSelectable,
            open: () => openRef.current?.()
        });
    }, [usesSheets, disablePopup, title, source, playerName, popupLocation, hasSelectable, total]);
    const showPopupRef = useRef(false);
    const updatePopupVisibility = useCallback(
        (value) => {
            if (showPopupRef.current === value) {
                return;
            }

            showPopupRef.current = value;
            setShowPopup(value);

            onPopupChange && onPopupChange({ source: source, visible: value });
        },
        [source, onPopupChange]
    );

    // A pile closed by hand stays closed until a prompt starts or stops wanting it open
    const wantsOpen = !!isPromptTarget || hasSelectable;
    useEffect(() => {
        setManualPopup(false);
    }, [wantsOpen]);

    useEffect(() => {
        if (manualPopup) {
            return;
        }

        updatePopupVisibility(wantsOpen);
    }, [wantsOpen, manualPopup, updatePopupVisibility]);

    let classNameStr = classNames('card-pile-link', className, {
        horizontal: orientation === 'horizontal' || orientation === 'exhausted',
        vertical: orientation === 'vertical'
    });

    const topCard = () => {
        if (cards.length === 0) {
            return;
        }
        let card = cards[0];
        if (!card.facedown && card.location !== 'deck') {
            return card;
        }
    };

    const card = topCard();

    const popup = !disablePopup && showPopup && (
        <CardPilePopup
            cardBack={cardBack}
            cards={cards}
            disableMouseOver={disableMouseOver}
            manualMode={manualMode}
            onCardClick={(card) => {
                if (closeOnClick) {
                    updatePopupVisibility(false);
                    setManualPopup(false);
                }

                onCardClick && onCardClick(card);
            }}
            onCloseClick={() => {
                updatePopupVisibility(false);
                setManualPopup(true);
            }}
            onMouseOut={onMouseOut}
            onMouseOver={onMouseOver}
            onTouchMove={onTouchMove}
            popupLocation={popupLocation}
            popupMenu={popupMenu}
            hasActiveHouse={hasActiveHouse}
            houses={houses}
            isMe={isMe}
            isSpectating={isSpectating}
            playerName={playerName}
            size={size}
            source={source}
            title={title}
        />
    );

    openRef.current = () => {
        updatePopupVisibility(true);
        setManualPopup(true);
    };

    const togglePopup = () => {
        if (!disablePopup) {
            updatePopupVisibility(!showPopup);
            setManualPopup(true);
        }
    };

    const zoomCard = () =>
        card &&
        onMouseOver &&
        onMouseOver({
            image: <CardImage card={{ ...card, location: 'zoom' }} cardBack={cardBack} />,
            size: 'normal'
        });

    if (variant === 'stack') {
        return (
            <div
                ref={pileRef}
                className={classNames('card-pile', className, {
                    'is-empty': total === 0,
                    'is-prompt-target': isPromptTarget,
                    'is-open': showPopup
                })}
                {...(source === 'deck' && { 'data-flip-deck': playerName })}
                data-sheet-opener=''
                title={title}
                onClick={togglePopup}
            >
                {total > 0 && <PileDepth count={total} />}
                {total > 0 && (
                    <div
                        className='pile-face'
                        style={{ translate: `0 calc(-1 * ${pileRise(total)})` }}
                        onMouseOver={zoomCard}
                        onMouseOut={card ? onMouseOut : undefined}
                    >
                        {card ? (
                            <CardImage card={card} cardBack={cardBack} size={size} />
                        ) : (
                            cardBack
                        )}
                    </div>
                )}
                <div className='pile-caption' aria-label={`${title}: ${count.shown}`}>
                    {icon && <Icon icon={icon} className='pile-caption-icon' />}
                    <span ref={count.ref}>{count.shown}</span>
                </div>
                {popup}
            </div>
        );
    }

    return (
        <div
            ref={pileRef}
            className={classNameStr}
            {...(source === 'deck' && { 'data-flip-deck': playerName })}
            data-sheet-opener=''
            onClick={() => {
                if (!disablePopup) {
                    updatePopupVisibility(!showPopup);
                    setManualPopup(true);
                }
            }}
        >
            {card && (
                <div
                    className='icon'
                    data-pile-target=''
                    onMouseOver={() =>
                        onMouseOver({
                            image: (
                                <CardImage
                                    card={{ ...card, location: 'zoom' }}
                                    cardBack={cardBack}
                                />
                            ),
                            size: 'normal'
                        })
                    }
                    onMouseOut={onMouseOut}
                >
                    <CardImage card={card} orientation='vertical' size='icon' />
                </div>
            )}
            <div className={'text ' + title.toLowerCase()}>{title}:</div>&nbsp;
            <div ref={count.ref} data-pile-target='' className={'counter ' + title.toLowerCase()}>
                {count.shown}
            </div>
            {popup}
        </div>
    );
};

CardPileLink.displayName = 'CardPileLink';
export default CardPileLink;
