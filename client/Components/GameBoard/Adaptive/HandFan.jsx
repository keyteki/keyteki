import { faHand, faXmark } from '@fortawesome/free-solid-svg-icons';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { motionOff } from '../../../flip';
import Icon from '../../Icon';
import Card from '../Card';
import CardPileLink from '../CardPileLink';
import { card as unit } from './adaptiveScale';

const fanTime = 350;
const spreadShare = 0.55;
const labelRoom = 40;

export const boardArea = (playerName) => {
    const view = document.querySelector('[data-board-scroll]')?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
        right: window.innerWidth,
        bottom: window.innerHeight
    };
    const side = document
        .querySelector(`[data-side][data-player="${CSS.escape(playerName || '')}"]`)
        ?.getBoundingClientRect();
    const rect = side ?? { ...view, bottom: (view.top + view.bottom) / 2 };
    const left = Math.max(rect.left, view.left);
    const right = Math.min(rect.right, view.right);
    const top = Math.max(rect.top, view.top);
    const bottom = Math.min(rect.bottom, view.bottom);
    return {
        backdrop: { left, top, width: right - left, height: bottom - top },
        left,
        width: right - left,
        top: top + labelRoom,
        height: bottom - top - labelRoom
    };
};

export const fanLayout = (count, area) => {
    const step = count > 1 ? Math.min(8, 48 / (count - 1)) : 0;
    const drop = (offset) => offset * offset * step * 0.006;
    const outer = (count - 1) / 2;
    const tall = 1 + drop(outer) + Math.sin((outer * step * Math.PI) / 180) * 0.75;
    const spanCards = 1 + Math.max(0, count - 1) * spreadShare;
    const scale = Math.max(
        0.6,
        Math.min(
            2.2,
            (area.width * 0.9) / (spanCards * unit.width),
            (area.height * 0.85) / (tall * unit.height)
        )
    );
    const cardWidth = unit.width * scale;
    const cardHeight = unit.height * scale;
    const middle = area.left + area.width / 2;
    const first = area.top + (area.height - tall * cardHeight) / 2;
    const places = Array.from({ length: count }, (_, index) => {
        const offset = index - outer;
        return {
            x: middle + offset * cardWidth * spreadShare - cardWidth / 2,
            y: first + (drop(outer) - drop(offset)) * cardHeight,
            rotate: -offset * step
        };
    });
    return { scale, places, middle, top: first, backdrop: area.backdrop };
};

const placed = ({ x, y, rotate }, scale = 1) =>
    `translate(${x}px, ${y}px) rotate(${rotate}deg) scale(${scale})`;

const FanCard = ({ card, place, home, scale, closing, cardProps }) => {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || motionOff()) {
            return;
        }
        const from = placed(home, home.scale / scale);
        const to = placed(place);
        const animation = el.animate(
            closing
                ? [{ transform: to }, { transform: from }]
                : [{ transform: from }, { transform: to }],
            { duration: fanTime, easing: 'ease-in-out', fill: 'forwards' }
        );
        return () => animation.cancel();
    }, [closing, home, place, scale]);

    return (
        <div
            ref={ref}
            data-fan-card=''
            className='pointer-events-auto absolute left-0 top-0 origin-top-left'
            style={{ transform: placed(place), '--fit': scale }}
        >
            <Card card={card} source='hand' {...cardProps} />
        </div>
    );
};

const HandFan = ({ cards, playerName, cardBack, onCardClick, onMouseOver, onMouseOut, size }) => {
    const { t } = useTranslation();
    const pileRef = useRef(null);
    const [state, setState] = useState('closed');
    const [layout, setLayout] = useState(null);
    const selecting = cards.some((card) => card.selectable);
    const shownToUs = cards
        .filter((card) => card.id)
        .map((card) => card.uuid)
        .join(',');
    const inHand = cards.map((card) => card.uuid).join(',');
    // Only a card revealed while already in the hand opens the fan: cards that arrive face up,
    // as every draw does for a spectator shown the hands, don't
    const seenRef = useRef(new Set(shownToUs ? shownToUs.split(',') : []));
    const heldRef = useRef(new Set(inHand ? inHand.split(',') : []));

    const open = useCallback(() => {
        if (cards.length === 0) {
            return;
        }
        const pile = pileRef.current?.getBoundingClientRect();
        const home = pile
            ? { x: pile.left, y: pile.top, rotate: 0, scale: pile.width / unit.width }
            : { x: 0, y: 0, rotate: 0, scale: 1 };
        setLayout({ ...fanLayout(cards.length, boardArea(playerName)), home });
        setState('open');
    }, [cards.length, playerName]);
    const close = useCallback(
        () => setState((current) => (current === 'open' ? 'closing' : current)),
        []
    );

    const openRef = useRef(open);
    openRef.current = open;

    useEffect(() => {
        if (selecting) {
            openRef.current();
        } else {
            close();
        }
    }, [selecting, close]);
    useEffect(() => {
        const shown = shownToUs ? shownToUs.split(',') : [];
        const fresh = shown.some((uuid) => !seenRef.current.has(uuid) && heldRef.current.has(uuid));
        seenRef.current = new Set(shown);
        heldRef.current = new Set(inHand ? inHand.split(',') : []);
        if (fresh) {
            openRef.current();
        }
    }, [shownToUs, inHand]);
    useEffect(() => {
        if (state !== 'closed' && cards.length === 0) {
            setState('closed');
        } else if (state === 'open' && layout && layout.places.length !== cards.length) {
            open();
        }
    }, [state, cards.length, layout, open]);

    useEffect(() => {
        if (state !== 'open') {
            return;
        }
        // A fan kept open for a selection is laid out again for the new size
        const resized = selecting ? () => openRef.current() : close;
        window.addEventListener('resize', resized);
        const away = (event) => {
            if (!event.target.closest?.('[data-fan-card]')) {
                close();
            }
        };
        document.addEventListener('pointerdown', away, true);
        return () => {
            document.removeEventListener('pointerdown', away, true);
            window.removeEventListener('resize', resized);
        };
    }, [state, selecting, close]);

    useEffect(() => {
        if (state !== 'closing') {
            return;
        }
        const timer = setTimeout(() => setState('closed'), motionOff() ? 0 : fanTime);
        return () => clearTimeout(timer);
    }, [state]);

    const out = state !== 'closed' && layout;

    return (
        <>
            <div
                ref={pileRef}
                className='hand-fan-pile'
                style={out ? { visibility: 'hidden' } : undefined}
                onClickCapture={(event) => {
                    event.stopPropagation();
                    if (state === 'closed') {
                        open();
                    }
                }}
            >
                <CardPileLink
                    variant='stack'
                    cards={cards}
                    cardBack={cardBack}
                    className='hand'
                    disablePopup
                    isPromptTarget={selecting}
                    icon={faHand}
                    playerName={playerName}
                    source='hand'
                    title={t('Hand')}
                />
            </div>
            {out &&
                createPortal(
                    <div className='pointer-events-none fixed inset-0 z-290'>
                        <div
                            className='pointer-events-auto absolute bg-panel/85 transition-opacity duration-300'
                            style={{ ...layout.backdrop, opacity: state === 'open' ? 1 : 0 }}
                        />
                        <div
                            className='pointer-events-auto absolute flex -translate-x-1/2 items-center gap-2 rounded-md bg-panel py-1 pl-2.5 pr-1 text-sm font-semibold text-ink shadow-md'
                            style={{ left: layout.middle, top: layout.backdrop.top + 6 }}
                        >
                            {t("{{name}}'s hand", { name: playerName })} ({cards.length})
                            <button
                                type='button'
                                aria-label={t('Close')}
                                title={t('Close')}
                                className='flex h-6 w-6 items-center justify-center rounded-sm text-ink-dim hover:bg-quiet hover:text-ink'
                                onClick={close}
                            >
                                <Icon icon={faXmark} />
                            </button>
                        </div>
                        {cards.slice(0, layout.places.length).map((card, index) => (
                            <FanCard
                                key={card.uuid}
                                card={card}
                                place={layout.places[index]}
                                home={layout.home}
                                scale={layout.scale}
                                closing={state === 'closing'}
                                cardProps={{
                                    cardBack,
                                    size,
                                    disableMouseOver: !card.id,
                                    onMouseOver,
                                    onMouseOut,
                                    onClick: card.selectable ? onCardClick : undefined
                                }}
                            />
                        ))}
                    </div>,
                    document.body
                )}
        </>
    );
};

export default HandFan;
