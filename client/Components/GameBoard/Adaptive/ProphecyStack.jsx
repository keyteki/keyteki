import classNames from 'classnames';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import CardImage from '../CardImage';
import CardMenu from '../CardMenu';
import { boardArea } from './HandFan';
import { TokenImage } from './IdentityStack';
import { useLayoutMode } from './useBoardLayout';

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
    onMouseOut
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
            {active && under.length > 0 && (
                <span
                    className='prophecy-under'
                    title={t('Cards under this prophecy')}
                    onMouseOver={(event) => {
                        if (isController) {
                            event.stopPropagation();
                            zoom({ ...under[under.length - 1], facedown: false });
                        }
                    }}
                >
                    {under.length}
                </span>
            )}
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

const ProphecyStack = ({ player, isController, ...cardProps }) => {
    const { t } = useTranslation();
    const mode = useLayoutMode();
    const phone = mode === 'narrow' || mode === 'short';
    const [open, setOpen] = useState(null);
    const [menuFor, setMenuFor] = useState(null);
    const cards = player.prophecyCards || [];
    const name = player.user?.username ?? player.name;
    const selecting = cards.some((card) => card.selectable);

    useEffect(() => {
        if (!phone) {
            setOpen(null);
        }
    }, [phone]);
    const openedToSelect = useRef(false);
    const openRef = useRef(open);
    openRef.current = open;
    useEffect(() => {
        if (phone && selecting) {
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

    const grid = (interactive) => (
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
                    onClick={() => setOpen(open ? null : boardArea(name).backdrop)}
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
                        {grid(true)}
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default ProphecyStack;
