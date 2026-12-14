import { useDraggable, useDroppable } from '@dnd-kit/core';
import { useUniqueId } from '@dnd-kit/utilities';
import classNames from 'classnames';
import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import CardImage from './CardImage';
import CardMenu from './CardMenu';
import { cardHoverStore } from './cardHoverStore';
import SquishableCardPanel from './SquishableCardPanel';
import { canDrag as canDragCard, canDrop } from './dropTargets';
import { useIsCarried } from './dragStore';
import { pulseCard, turnCard } from '../../flip';
import { useRenderCount } from '../../perf';
import { card as cardUnit, stackPeek } from './Adaptive/adaptiveScale';

// Module-level coordinator so that opening one card menu closes any other
// card menu that is currently open. Each Card subscribes on mount and
// dispatches when it opens its menu; subscribers ignore their own events.
const cardMenuCoordinator = (() => {
    const target = typeof EventTarget !== 'undefined' ? new EventTarget() : null;
    let nextId = 0;
    return {
        nextId: () => ++nextId,
        announceOpen(id) {
            target?.dispatchEvent(new CustomEvent('cardmenu:open', { detail: id }));
        },
        subscribe(id, onOtherOpen) {
            if (!target) {
                return () => {};
            }
            const handler = (event) => {
                if (event.detail !== id) {
                    onOtherOpen();
                }
            };
            target.addEventListener('cardmenu:open', handler);
            return () => target.removeEventListener('cardmenu:open', handler);
        }
    };
})();

// A token creature zooms to the card underneath, with the token's counters but not its power and armor
const zoomedCard = (card) =>
    card.versusCard
        ? {
              ...card.versusCard,
              armorPrinted: undefined,
              tokens: { ...card.tokens, armor: undefined },
              upgrades: card.upgrades,
              pseudoDamage: card.pseudoDamage,
              wardBroken: card.wardBroken
          }
        : card;

const CardView = ({
    canDrag,
    card,
    cardBack,
    className,
    disableMouseOver,
    halfSize = false,
    hasActiveHouse = false,
    isMe = false,
    isSpectating = true,
    onClick,
    onMenuItemClick,
    onMouseOut,
    onMouseOver,
    orientation = 'vertical',
    size,
    source,
    style,
    surfaceClip,
    wrapped = true
}) => {
    useRenderCount('Card');
    const { i18n } = useTranslation();

    const sizeClass = {
        [size]: size !== 'normal'
    };

    const [showMenu, setShowMenu] = useState(false);
    const cardFrameRef = useRef(null);
    const menuIdRef = useRef(null);
    if (menuIdRef.current === null) {
        menuIdRef.current = cardMenuCoordinator.nextId();
    }

    // Close this card's menu when another card opens its menu, and when
    // the user mousedowns anywhere outside our card-frame.
    useEffect(() => {
        if (!showMenu) {
            return;
        }
        const unsubscribe = cardMenuCoordinator.subscribe(menuIdRef.current, () =>
            setShowMenu(false)
        );
        const onDocMouseDown = (event) => {
            if (cardFrameRef.current && !cardFrameRef.current.contains(event.target)) {
                setShowMenu(false);
            }
        };
        document.addEventListener('mousedown', onDocMouseDown);
        return () => {
            unsubscribe();
            document.removeEventListener('mousedown', onDocMouseDown);
        };
    }, [showMenu]);

    const surfaceRef = useRef(null);
    const exhausted = !!card?.exhausted;
    const tokens = JSON.stringify(card?.tokens ?? {});
    const shown = useRef({ exhausted, tokens });
    useLayoutEffect(() => {
        const was = shown.current;
        shown.current = { exhausted, tokens };
        if (was.exhausted !== exhausted) {
            turnCard(surfaceRef.current, exhausted);
        } else if (was.tokens !== tokens) {
            pulseCard(surfaceRef.current);
        }
    }, [exhausted, tokens]);

    const isCarried = useIsCarried(card?.uuid);
    const {
        attributes,
        listeners,
        setNodeRef: setDragNode
    } = useDraggable({
        id: useUniqueId(`card-${card?.uuid}-${source}`),
        disabled: isSpectating || !canDragCard(card, source, !!canDrag),
        data: { card, source, manualMode: !!canDrag }
    });
    const {
        active: dragging,
        isOver: fightOver,
        setNodeRef: setFightNode
    } = useDroppable({
        id: useUniqueId(`fight-${card?.uuid}`),
        disabled: source !== 'play area' || isMe || card?.type !== 'creature',
        data: { source: 'fight', at: card?.uuid }
    });
    const fightable =
        !!dragging && canDrop({ ...dragging.data.current, target: 'fight', at: card?.uuid });
    const frameRef = useCallback(
        (node) => {
            setDragNode(node);
            setFightNode(node);
            cardFrameRef.current = node;
        },
        [setDragNode, setFightNode]
    );

    const isAllowedMenuSource = () => {
        return source === 'play area' && !isSpectating;
    };

    const onCardClicked = (event, card) => {
        event.preventDefault();
        event.stopPropagation();

        if (isAllowedMenuSource() && card.menu && card.menu.length !== 0) {
            const opening = !showMenu;
            setShowMenu(opening);
            if (opening) {
                cardMenuCoordinator.announceOpen(menuIdRef.current);
                // A tap shows the card's zoom first, which would cover the menu
                cardHoverStore.clear();
            }
            return;
        }

        onClick && onClick(card);
    };
    const getCardSizeMultiplier = () => {
        switch (size) {
            case 'small':
                return 0.6;
            case 'large':
                return 1.4;
            case 'x-large':
                return 2;
        }

        return 1;
    };

    const getupgrades = () => {
        if (!['full deck', 'play area'].includes(source) || !card.upgrades) {
            return null;
        }

        const scale = `var(--fit, ${getCardSizeMultiplier()})`;
        const upgrades = card.upgrades.map((upgrade, index) => {
            const rise = index + 1;
            // An exhausted creature is shorter than the upgrade behind it, which would show below it
            const below =
                card.exhausted && !halfSize
                    ? cardUnit.height - cardUnit.width - rise * stackPeek
                    : 0;
            const returnedupgrade = (
                <Card
                    key={upgrade.uuid}
                    source={source}
                    card={upgrade}
                    style={{
                        top: `calc(var(--taunt-step, 0px) - ${rise * stackPeek}px * ${scale})`,
                        zIndex: 10 - rise
                    }}
                    surfaceClip={
                        below > 0
                            ? `polygon(-20px -20px, calc(100% + 20px) -20px, calc(100% + 20px) calc(100% - ${below}px * ${scale}), -20px calc(100% - ${below}px * ${scale}))`
                            : undefined
                    }
                    wrapped={false}
                    onMouseOver={
                        !disableMouseOver && onMouseOver
                            ? (upgrade) => onMouseOver(upgrade)
                            : undefined
                    }
                    onMouseOut={!disableMouseOver && onMouseOut}
                    onClick={onClick}
                    onMenuItemClick={onMenuItemClick}
                    size={size}
                    halfSize={halfSize}
                    hasActiveHouse={hasActiveHouse}
                    isMe={isMe}
                    isSpectating={isSpectating}
                />
            );

            return returnedupgrade;
        });

        return upgrades;
    };

    const renderUnderneathCards = () => {
        // TODO: Right now it is assumed that all cards in the childCards array
        // are being placed underneath the current card. In the future there may
        // be other types of cards in this array and it should be filtered.
        const underneathCards = card.childCards;
        if (!underneathCards || underneathCards.length === 0) {
            return;
        }

        const maxCards = 1 + (underneathCards.length - 1) / 6;
        return (
            <SquishableCardPanel
                cardBack={cardBack}
                cardSize={size}
                cards={underneathCards}
                className='underneath'
                halfSize={halfSize}
                maxCards={maxCards}
                onCardClick={onClick}
                onMouseOut={onMouseOut}
                onMouseOver={onMouseOver}
                hasActiveHouse={hasActiveHouse}
                isMe={isMe}
                source='underneath'
            />
        );
    };

    const getCardOrdering = () => {
        if (!card.order) {
            return null;
        }

        return <div className='card-ordering'>{card.order}</div>;
    };

    const shouldShowMenu = () => {
        if (!isAllowedMenuSource()) {
            return false;
        }

        if (!card.menu || !showMenu) {
            return false;
        }

        return true;
    };

    const getCardName = (card) => {
        if (i18n.language === 'en') {
            return card.name;
        }
        return card.locale && card.locale[i18n.language]
            ? card.locale[i18n.language].name
            : card.name;
    };

    const getCard = () => {
        if (!card) {
            return <div />;
        }

        const shouldMuteCannotPlay = !isSpectating && hasActiveHouse;
        const statusClass = getStatusClass();

        const cardClass = classNames(
            'game-card',
            `card-type-${card.type}`,
            className,
            sizeClass,
            halfSize ? 'halfSize' : '',
            statusClass,
            {
                'custom-card': card.code && card.code.startsWith('custom'),
                horizontal: orientation !== 'vertical' || card.exhausted,
                vertical: orientation === 'vertical' && !card.exhausted,
                'can-play':
                    !card.unselectable && card.canPlay && !card.selected && !card.selectable,
                'cannot-play':
                    shouldMuteCannotPlay &&
                    typeof card.canPlay === 'boolean' &&
                    !card.canPlay &&
                    !card.selected &&
                    !card.selectable,
                unselectable: card.unselectable,
                dragging: isCarried,
                controlled: card.controlled,
                copying: card.copying,
                taunt: card.taunt && source === 'play area'
            }
        );
        const imageClass = classNames(
            'card-image vertical',
            sizeClass,
            halfSize ? 'halfSize' : '',
            {
                exhausted:
                    orientation === 'exhausted' || card.exhausted || orientation === 'horizontal'
            }
        );
        const image = card ? (
            <div className={imageClass}>
                <CardImage card={card} cardBack={cardBack} halfSize={halfSize} />
            </div>
        ) : null;
        return (
            <div
                className={classNames('card-frame', { 'upgrade-frame': !wrapped })}
                ref={frameRef}
                style={
                    wrapped && !isCarried
                        ? undefined
                        : { ...(!wrapped && style), ...(isCarried && { visibility: 'hidden' }) }
                }
                {...(!wrapped && flipProps)}
                {...attributes}
                aria-disabled={undefined}
                {...listeners}
            >
                {getCardOrdering()}
                {fightable && <div className={classNames('fight-target', { over: fightOver })} />}
                <div
                    ref={surfaceRef}
                    data-card-surface=''
                    data-pressed={card.pressed ? '' : undefined}
                    className={cardClass}
                    style={surfaceClip && { clipPath: surfaceClip }}
                    onMouseOver={
                        // A card hidden from this player has no name, and zooming its back shows nothing
                        !disableMouseOver && onMouseOver && card.name
                            ? () =>
                                  onMouseOver({
                                      image: (
                                          <CardImage
                                              card={{
                                                  ...zoomedCard(card),
                                                  facedown: false,
                                                  inPlay: card.location === 'play area',
                                                  location: 'zoom'
                                              }}
                                              cardBack={cardBack}
                                          />
                                      ),
                                      size: 'normal'
                                  })
                            : undefined
                    }
                    onMouseOut={!disableMouseOver ? onMouseOut : undefined}
                    onClick={(event) => onCardClicked(event, card)}
                >
                    <div>
                        <span className='card-name'>{getCardName(card)}</span>
                        {image}
                    </div>
                </div>
                {shouldShowMenu() && (
                    <CardMenu
                        menu={card.menu}
                        onMenuItemClick={(menuItem) => {
                            onMenuItemClick && onMenuItemClick(card, menuItem);
                            setShowMenu(!showMenu);
                        }}
                    />
                )}
            </div>
        );
    };

    const getStatusClass = () => {
        if (!card) {
            return undefined;
        }

        if (card.selected) {
            return 'selected';
        } else if (card.selectable) {
            return 'selectable';
        } else if (card.new) {
            return 'new';
        }

        return undefined;
    };

    const flipProps = { 'data-flip': card.uuid, 'data-flip-source': source };

    if (wrapped) {
        return (
            <div className='card-wrapper' style={style} {...flipProps}>
                {getCard()}
                {getupgrades()}
                {renderUnderneathCards()}
            </div>
        );
    }

    return getCard();
};

const shallowEqualStyle = (a, b) => {
    if (a === b) {
        return true;
    }
    if (!a || !b) {
        return false;
    }
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]));
};

const propsEqual = (previous, next) => {
    const keys = Object.keys(previous);
    return (
        keys.length === Object.keys(next).length &&
        keys.every((key) =>
            key === 'style'
                ? shallowEqualStyle(previous.style, next.style)
                : Object.is(previous[key], next[key])
        )
    );
};

const Card = memo(CardView, propsEqual);

Card.displayName = 'Card';

export default Card;
