import classNames from 'classnames';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import CardImage from '../CardImage';
import CardMenu from '../CardMenu';
import CardPilePopup from '../CardPilePopup';
import { usePopupHost } from '../PopupContainer';
import { TokenImage } from './IdentityStack';
import { sheetStore } from './sheetStore';

const prophecyGroup = 'prophecies';
// Keep in step with .card-menu's width in tailwind.css
const menuWidth = 200;
const menuGap = 4;

// Drawn over the whole page: inside the stack it would fade with an inactive prophecy and sit under the hand
const ProphecyMenu = ({ anchor, menu, onMenuItemClick, onClose }) => {
    const menuRef = useRef(null);
    const [place, setPlace] = useState(null);
    useLayoutEffect(() => {
        const placeMenu = () => {
            const rect = anchor.getBoundingClientRect();
            const height = menuRef.current?.offsetHeight ?? 0;
            const right = rect.right + menuGap;
            const lowest = window.innerHeight - height - menuGap;
            setPlace({
                top: Math.max(
                    menuGap,
                    rect.top <= lowest ? rect.top : Math.min(lowest, rect.bottom - height)
                ),
                left:
                    right + menuWidth <= window.innerWidth
                        ? right
                        : Math.max(menuGap, rect.left - menuWidth - menuGap)
            });
        };
        placeMenu();
        window.addEventListener('resize', placeMenu);
        window.addEventListener('scroll', placeMenu, true);
        return () => {
            window.removeEventListener('resize', placeMenu);
            window.removeEventListener('scroll', placeMenu, true);
        };
    }, [anchor, menu]);
    useEffect(() => {
        const away = (event) => {
            if (!menuRef.current?.contains(event.target) && !anchor.contains(event.target)) {
                swallowNextClick();
                onClose();
            }
        };
        document.addEventListener('pointerdown', away, true);
        return () => document.removeEventListener('pointerdown', away, true);
    }, [anchor, onClose]);

    return createPortal(
        <div
            ref={menuRef}
            className='prophecy-menu'
            style={place ?? { visibility: 'hidden' }}
            onClick={(event) => event.stopPropagation()}
        >
            <CardMenu menu={menu} onMenuItemClick={onMenuItemClick} />
        </div>,
        document.body
    );
};

// Tapping away only closes the menu: the click that follows mustn't reach the card or button under it
const swallowNextClick = () => {
    const swallow = (event) => {
        event.preventDefault();
        event.stopPropagation();
    };
    const stop = () => document.removeEventListener('click', swallow, true);
    document.addEventListener('click', swallow, { capture: true, once: true });
    // A touch tap's click can land a task or two after pointerup; a cancelled press has none
    document.addEventListener('pointerup', () => setTimeout(stop, 400), {
        capture: true,
        once: true
    });
    document.addEventListener('pointercancel', stop, { capture: true, once: true });
};

const pileSource = (prophecy) => `prophecy-${prophecy.uuid}`;

const ProphecyCard = ({
    card,
    isController,
    manualMode,
    menuOpen,
    onToggleMenu,
    onCardClick,
    onClickProphecy,
    onMenuItemClick,
    onMouseOver,
    onMouseOut,
    onShowUnder
}) => {
    const { t } = useTranslation();
    const faceRef = useRef(null);
    const active = card.activeProphecy;
    const canActivate = !active && Boolean(card.canActivateProphecy);
    const clickable = isController && (card.canActivateProphecy || manualMode);
    const hasMenu = manualMode && card.menu?.length > 0;
    const under = card.childCards || [];

    const onClick = card.selectable
        ? () => onCardClick(card)
        : clickable
          ? () => (hasMenu ? onToggleMenu(card.uuid) : onClickProphecy(card))
          : active && under.length > 0 && onShowUnder
            ? () => onShowUnder(card.uuid)
            : undefined;

    const zoom = (shown) =>
        onMouseOver({
            image: shown.facedown ? (
                <img src={Constants.DefaultCard} className='block h-full w-full' />
            ) : (
                <CardImage card={{ ...shown, location: 'zoom' }} />
            ),
            size: 'normal'
        });

    return (
        <div
            ref={faceRef}
            data-prophecy={card.uuid}
            className={classNames('prophecy-face', {
                active,
                'can-activate': canActivate,
                inactive: !active && !canActivate,
                selectable: card.selectable,
                selected: card.selected,
                clickable: Boolean(onClick)
            })}
            onClick={onClick}
            onMouseOver={() => zoom(card)}
            onMouseOut={onMouseOut}
            title={card.facedown ? t('Face-down prophecy') : t(card.name)}
        >
            {card.facedown ? (
                <img src={Constants.DefaultCard} alt='' draggable={false} />
            ) : (
                <TokenImage image={card.image} alt='' draggable={false} />
            )}
            {active &&
                under.length > 0 &&
                (onShowUnder ? (
                    <button
                        type='button'
                        className='prophecy-under'
                        title={t('Cards under this prophecy')}
                        onMouseOver={(event) => event.stopPropagation()}
                        onClick={(event) => {
                            event.stopPropagation();
                            onShowUnder(card.uuid);
                        }}
                    >
                        {under.length}
                    </button>
                ) : (
                    <span className='prophecy-under'>{under.length}</span>
                ))}
            {menuOpen && hasMenu && faceRef.current && (
                <ProphecyMenu
                    anchor={faceRef.current}
                    menu={card.menu}
                    onMenuItemClick={(menuItem) => {
                        onMenuItemClick(card, menuItem);
                        onToggleMenu(null);
                    }}
                    onClose={() => onToggleMenu(null)}
                />
            )}
        </div>
    );
};

const ProphecyStack = ({ player, isController, pileProps, ...cardProps }) => {
    const { t } = useTranslation();
    const usesSheets = usePopupHost() === 'sheet';
    const [underOf, setUnderOf] = useState(null);
    const [menuFor, setMenuFor] = useState(null);
    const cards = player.prophecyCards || [];
    const name = player.user?.username ?? player.name;
    const selecting = cards.some((card) => card.selectable);
    const side = pileProps?.popupLocation;
    const piles = JSON.stringify(
        cards
            .filter((card) => card.activeProphecy && card.childCards?.length > 0)
            .map((card) => ({ uuid: card.uuid, name: card.name, count: card.childCards.length }))
    );

    useEffect(() => {
        if (!usesSheets) {
            return;
        }
        const unregister = JSON.parse(piles).map((prophecy) =>
            sheetStore.register({
                id: `${name}:${pileSource(prophecy)}`,
                player: name,
                group: prophecyGroup,
                side,
                source: pileSource(prophecy),
                title: t(prophecy.name),
                count: prophecy.count,
                selectable: false,
                open: () => setUnderOf(prophecy.uuid)
            })
        );
        return () => unregister.forEach((done) => done());
    }, [usesSheets, piles, name, side, t]);

    const underCount =
        cards.find((card) => card.uuid === underOf && card.activeProphecy)?.childCards?.length ?? 0;
    useEffect(() => {
        if (underOf && underCount === 0) {
            setUnderOf(null);
        }
    }, [underOf, underCount]);
    // The drawer and menu cover the board, so the prophecy to choose couldn't be reached
    useEffect(() => {
        if (selecting) {
            setUnderOf(null);
            setMenuFor(null);
        }
    }, [selecting]);

    if (cards.length === 0) {
        return null;
    }

    const underProphecy = cards.find((card) => card.uuid === underOf && card.activeProphecy);
    // Cards under a prophecy are face down, but their controller may look at them
    const underCards = (underProphecy?.childCards || []).map((card) =>
        isController && card.id ? { ...card, facedown: false } : card
    );

    return (
        <div className='prophecy-stack' data-prophecies=''>
            <div className='prophecy-grid'>
                {cards.map((card) => (
                    <ProphecyCard
                        key={card.uuid}
                        card={card}
                        isController={isController}
                        menuOpen={menuFor === card.uuid}
                        onToggleMenu={(uuid) =>
                            setMenuFor((current) => (current === uuid ? null : uuid))
                        }
                        onShowUnder={(uuid) =>
                            setUnderOf((current) => (current === uuid ? null : uuid))
                        }
                        {...cardProps}
                    />
                ))}
            </div>
            {underProphecy && underCards.length > 0 && (
                <div
                    className='prophecy-pile'
                    style={{ '--pile-cards': Math.min(underCards.length, 5) }}
                >
                    <CardPilePopup
                        {...pileProps}
                        cards={underCards}
                        group={prophecyGroup}
                        houses={undefined}
                        onCloseClick={() => setUnderOf(null)}
                        source={pileSource(underProphecy)}
                        storageName='prophecy-pile'
                        title={t(underProphecy.name)}
                    />
                </div>
            )}
        </div>
    );
};

export default ProphecyStack;
