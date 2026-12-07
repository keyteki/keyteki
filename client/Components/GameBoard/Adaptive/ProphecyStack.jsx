import classNames from 'classnames';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import CardImage from '../CardImage';
import CardMenu from '../CardMenu';
import CardPilePopup from '../CardPilePopup';
import { usePopupHost } from '../PopupContainer';
import { boardArea } from './HandFan';
import { TokenImage } from './IdentityStack';
import { sheetStore } from './sheetStore';
import { useLayoutMode } from './useBoardLayout';

const prophecyGroup = 'prophecies';
const pileSource = (prophecy) => `prophecy-${prophecy.uuid}`;

const ProphecyCard = ({
    card,
    isController,
    manualMode,
    interactive,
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
    const active = card.activeProphecy;
    const canActivate = !active && Boolean(card.canActivateProphecy);
    const clickable = isController && (card.canActivateProphecy || manualMode);
    const hasMenu = manualMode && card.menu?.length > 0;
    const under = card.childCards || [];

    const onClick = !interactive
        ? undefined
        : card.selectable
        ? () => onCardClick(card)
        : clickable
        ? () => (hasMenu ? onToggleMenu(card.uuid) : onClickProphecy(card))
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
                (interactive && onShowUnder ? (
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
            {interactive && menuOpen && hasMenu && (
                <CardMenu
                    menu={card.menu}
                    onMenuItemClick={(menuItem) => {
                        onMenuItemClick(card, menuItem);
                        onToggleMenu(null);
                    }}
                />
            )}
        </div>
    );
};

const ProphecyStack = ({ player, isController, pileProps, ...cardProps }) => {
    const { t } = useTranslation();
    const usesSheets = usePopupHost() === 'sheet';
    const [underOf, setUnderOf] = useState(null);
    const mode = useLayoutMode();
    const phone = mode === 'narrow' || mode === 'short';
    const [open, setOpen] = useState(null);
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

    useEffect(() => {
        if (!phone) {
            setOpen(null);
        }
    }, [phone]);
    const underCount =
        cards.find((card) => card.uuid === underOf && card.activeProphecy)?.childCards?.length ?? 0;
    useEffect(() => {
        if (underOf && underCount === 0) {
            setUnderOf(null);
        }
    }, [underOf, underCount]);
    const openedToSelect = useRef(false);
    const openRef = useRef(open);
    openRef.current = open;
    useEffect(() => {
        if (phone && selecting) {
            // The drawer sits over the overlay, so the prophecy couldn't be chosen
            setUnderOf(null);
            if (!openRef.current) {
                openedToSelect.current = true;
                setOpen(boardArea(name).backdrop);
            }
        } else if (openedToSelect.current) {
            openedToSelect.current = false;
            setOpen(null);
        }
    }, [phone, selecting, name]);
    const isOpen = Boolean(open);
    useEffect(() => {
        if (!isOpen) {
            return;
        }
        const resized = () => setOpen(boardArea(name).backdrop);
        window.addEventListener('resize', resized);
        return () => window.removeEventListener('resize', resized);
    }, [isOpen, name]);

    if (cards.length === 0) {
        return null;
    }

    // Only a prophecy to activate or choose needs the overlay; otherwise a tap shows the cards under them
    const actionable =
        selecting ||
        (isController &&
            cards.some(
                (card) =>
                    card.canActivateProphecy || (cardProps.manualMode && card.menu?.length > 0)
            ));
    const firstPile = cards.find((card) => card.activeProphecy && card.childCards?.length > 0);
    const underProphecy = cards.find((card) => card.uuid === underOf && card.activeProphecy);
    // Cards under a prophecy are face down, but their controller may look at them
    const underCards = (underProphecy?.childCards || []).map((card) =>
        isController && card.id ? { ...card, facedown: false } : card
    );

    const grid = (interactive, showUnder = true) => (
        <div className='prophecy-grid'>
            {cards.map((card) => (
                <ProphecyCard
                    key={card.uuid}
                    card={card}
                    isController={isController}
                    interactive={interactive}
                    menuOpen={menuFor === card.uuid}
                    onToggleMenu={(uuid) =>
                        setMenuFor((current) => (current === uuid ? null : uuid))
                    }
                    onShowUnder={
                        showUnder
                            ? (uuid) => {
                                  setOpen(null);
                                  setUnderOf((current) => (current === uuid ? null : uuid));
                              }
                            : undefined
                    }
                    {...cardProps}
                />
            ))}
        </div>
    );

    return (
        <div className='prophecy-stack' data-prophecies=''>
            {phone ? (
                <button
                    type='button'
                    className='prophecy-toggle'
                    aria-label={t('Prophecies')}
                    aria-expanded={Boolean(open)}
                    onClick={() => {
                        if (open) {
                            setOpen(null);
                        } else if (usesSheets && isController && !actionable && firstPile) {
                            setUnderOf(firstPile.uuid);
                        } else {
                            setOpen(boardArea(name).backdrop);
                        }
                    }}
                >
                    {grid(false)}
                </button>
            ) : (
                grid(true)
            )}
            {open &&
                createPortal(
                    <div
                        className='prophecy-sheet'
                        style={open}
                        onClick={(event) => {
                            if (event.target === event.currentTarget && !selecting) {
                                setOpen(null);
                            }
                        }}
                    >
                        <div className='prophecy-sheet-title'>
                            {t("{{name}}'s prophecies", { name })}
                        </div>
                        {/* Closing the overlay to show a pile would leave a prophecy choice unanswerable */}
                        {grid(true, !selecting)}
                    </div>,
                    document.body
                )}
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
