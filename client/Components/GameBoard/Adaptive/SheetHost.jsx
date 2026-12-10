import { faXmark } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { motionOff } from '../../../flip';
import Icon from '../../Icon';
import { useIsDragging } from '../dragStore';
import { pilesOf, sheetStore, slideTime, useSheetState } from './sheetStore';

const tapSlop = 10;
const tapTime = 500;
const swipeDistance = 24;
const chipDwell = 300;
const margin = 8;
// Keep in step with --card-base-width in tailwind.css
const cardBaseWidth = 65;

const holds = (rect, x, y) =>
    x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

const boardOf = (sheet) =>
    sheet.playerName
        ? document.querySelector(`[data-side][data-player="${CSS.escape(sheet.playerName)}"]`)
        : document.querySelector(`[data-side="${sheet.side}"]`);

const handTrayBelow = (sheet, board) => {
    const tray =
        sheet.side === 'bottom' ? document.querySelector('[data-region="hand-tray"]') : null;
    const rect = tray?.getBoundingClientRect();
    return rect && rect.top >= board.bottom - 2 ? rect : null;
};

const viewRect = () =>
    document.querySelector('[data-board-scroll]')?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
        right: window.innerWidth,
        bottom: window.innerHeight
    };

const cardFit = () => Math.min(96, Math.max(72, window.innerWidth / 5)) / cardBaseWidth;

const SheetFrame = ({ sheetKey, sheet, open, piles }) => {
    const { t } = useTranslation();
    const fromTop = sheet.side === 'top';
    const boxRef = useRef(null);
    const frameRef = useRef(null);
    const bodyRef = useRef(null);
    const chipsRef = useRef(null);
    const [visible, setVisible] = useState(false);
    const [strip, setStrip] = useState(false);
    const [tucked, setTucked] = useState(false);
    const [pull, setPull] = useState(0);
    const [fit, setFit] = useState(cardFit);
    const dragging = useIsDragging();
    const setContent = useCallback((node) => sheetStore.setContentNode(sheetKey, node), [sheetKey]);

    useLayoutEffect(() => {
        if (!open) {
            // The pile's cards go as it closes, so the sheet keeps its height as it slides away
            const body = bodyRef.current;
            if (body) {
                body.style.height = `${body.offsetHeight}px`;
            }
            setVisible(false);
            return;
        }
        bodyRef.current?.style.removeProperty('height');
        const frame = requestAnimationFrame(() => setVisible(true));
        return () => cancelAnimationFrame(frame);
    }, [open]);

    useLayoutEffect(() => {
        if (open) {
            setStrip(false);
        }
    }, [open, sheet.id]);

    // Placed by style rather than state, so following the board never draws the cards again
    const place = useCallback(() => {
        const box = boxRef.current;
        const frame = frameRef.current;
        if (!box || !frame) {
            return;
        }
        const view = viewRect();
        const boardElement = boardOf(sheet);
        const boardRect = boardElement?.getBoundingClientRect() ?? {
            ...view,
            top: fromTop ? view.top : (view.top + view.bottom) / 2,
            bottom: fromTop ? (view.top + view.bottom) / 2 : view.bottom
        };
        const tray = boardElement ? handTrayBelow(sheet, boardRect) : null;
        const top = Math.max(boardRect.top, view.top);
        const bottom = Math.min(tray ? tray.bottom : boardRect.bottom, view.bottom);
        const left = Math.max(boardRect.left, view.left);
        const right = Math.min(boardRect.right, view.right);
        Object.assign(box.style, {
            left: `${left}px`,
            top: `${top}px`,
            width: `${Math.max(0, right - left)}px`,
            height: `${Math.max(0, bottom - top)}px`
        });
        frame.style.maxWidth = `${Math.max(160, right - left - margin * 2)}px`;
        frame.style.maxHeight = `${Math.max(0, bottom - top)}px`;
    }, [sheet, fromTop]);

    useLayoutEffect(() => {
        place();
    });
    useEffect(() => {
        let frame = null;
        const soon = () => {
            if (frame === null) {
                frame = requestAnimationFrame(() => {
                    frame = null;
                    place();
                });
            }
        };
        const resize = () => {
            setFit(cardFit());
            soon();
        };
        const observer = new ResizeObserver(soon);
        const board = boardOf(sheet);
        if (board) {
            observer.observe(board);
        }
        document.addEventListener('scroll', soon, { capture: true, passive: true });
        window.addEventListener('resize', resize);
        return () => {
            observer.disconnect();
            document.removeEventListener('scroll', soon, { capture: true });
            window.removeEventListener('resize', resize);
            if (frame !== null) {
                cancelAnimationFrame(frame);
            }
        };
    }, [place, sheet]);

    // A card carried off the sheet tucks it half away, so the board shows; carried back over it, the sheet opens
    // again. Resting the card on another pile's chip opens that pile, to drop it there.
    const pilesRef = useRef([]);
    useEffect(() => {
        const frame = frameRef.current;
        if (!open || !dragging || !frame) {
            return;
        }
        let dwell = null;
        let chipUnder = null;
        const follow = (x, y) => {
            const over = holds(frame.getBoundingClientRect(), x, y);
            setTucked(!over);
            const chip = over
                ? [...(chipsRef.current?.querySelectorAll('[data-pile-id]') ?? [])].find(
                      (element) => holds(element.getBoundingClientRect(), x, y)
                  )
                : null;
            if (chip === chipUnder) {
                return;
            }
            chipUnder = chip;
            clearTimeout(dwell);
            const pile =
                chip && !chip.hasAttribute('data-current')
                    ? pilesRef.current.find((entry) => entry.id === chip.dataset.pileId)
                    : null;
            if (pile) {
                dwell = setTimeout(() => pile.open(), chipDwell);
            }
        };
        const onPointerMove = (event) => follow(event.clientX, event.clientY);
        const onTouchMove = (event) => {
            const touch = event.touches[0];
            if (touch) {
                follow(touch.clientX, touch.clientY);
            }
        };
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('touchmove', onTouchMove, { passive: true });
        return () => {
            clearTimeout(dwell);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('touchmove', onTouchMove);
            setTucked(false);
        };
    }, [open, dragging]);

    // A swipe on the header towards the sheet's edge closes it
    const closeRef = useRef(sheet.close);
    closeRef.current = sheet.close;
    const gesture = useRef(null);
    const towards = (dy) => (fromTop ? -dy : dy);
    const onTouchStart = (event) => {
        const touch = event.touches[0];
        gesture.current = event.touches.length === 1 ? { y: touch.clientY, dy: 0 } : null;
    };
    const onTouchMove = (event) => {
        const touch = event.touches[0];
        if (!gesture.current || !touch) {
            return;
        }
        gesture.current.dy = touch.clientY - gesture.current.y;
        setPull(Math.max(0, towards(gesture.current.dy)));
    };
    const onTouchEnd = () => {
        const finished = gesture.current;
        gesture.current = null;
        setPull(0);
        if (finished && towards(finished.dy) > swipeDistance) {
            closeRef.current();
        }
    };

    useLayoutEffect(() => {
        const chips = chipsRef.current;
        const chip = chips?.querySelector('[data-current]');
        if (!chip) {
            return;
        }
        const left = chip.offsetLeft - chips.offsetLeft;
        if (left < chips.scrollLeft) {
            chips.scrollLeft = left;
        } else if (left + chip.offsetWidth > chips.scrollLeft + chips.clientWidth) {
            chips.scrollLeft = left + chip.offsetWidth - chips.clientWidth;
        }
    }, [sheet.id, piles]);

    const playerPiles = sheet.playerName ? pilesOf(piles, sheet.playerName, sheet.group) : [];
    pilesRef.current = playerPiles;
    const shown = visible && open;
    const pulled = pull * (fromTop ? -1 : 1);
    const away = fromTop ? '-100%' : '100%';
    const half = fromTop ? '-50%' : '50%';

    return (
        <div ref={boxRef} className='board-sheet-box'>
            <div
                ref={frameRef}
                data-popup=''
                data-sheet={sheet.id}
                data-sheet-player={sheet.playerName}
                data-sheet-height={strip ? 'strip' : tucked ? 'peek' : 'full'}
                className={classNames('board-sheet', fromTop ? 'from-top' : 'from-bottom', {
                    open
                })}
                style={{
                    translate: shown
                        ? tucked
                            ? `0 calc(${half} + ${pulled}px)`
                            : `0 ${pulled}px`
                        : `0 ${away}`,
                    transition: motionOff() || pull ? 'none' : `translate ${slideTime}ms ease-out`
                }}
                onClick={(event) => event.stopPropagation()}
            >
                <button
                    type='button'
                    data-sheet-handle=''
                    aria-label={strip ? t('Show the cards') : t('Hide the cards')}
                    title={strip ? t('Show the cards') : t('Hide the cards')}
                    aria-expanded={!strip}
                    className='board-sheet-handle'
                    onClick={() => setStrip((current) => !current)}
                    onTouchStart={onTouchStart}
                    onTouchMove={onTouchMove}
                    onTouchEnd={onTouchEnd}
                    onTouchCancel={onTouchEnd}
                >
                    <span />
                </button>
                <div
                    className='board-sheet-header'
                    onTouchStart={onTouchStart}
                    onTouchMove={onTouchMove}
                    onTouchEnd={onTouchEnd}
                    onTouchCancel={onTouchEnd}
                >
                    {sheet.playerName && (
                        <span className='board-sheet-player' title={sheet.playerName}>
                            {sheet.playerName}
                        </span>
                    )}
                    <div ref={chipsRef} className='board-sheet-chips'>
                        {playerPiles.length > 0
                            ? playerPiles.map((pile) => {
                                  const current = pile.id === sheet.id;
                                  const choose = pile.selectable && !current;
                                  return (
                                      <button
                                          key={pile.id}
                                          type='button'
                                          data-pile-chip={pile.source}
                                          data-pile-id={pile.id}
                                          data-current={current ? '' : undefined}
                                          data-choose={choose ? '' : undefined}
                                          className={classNames('board-sheet-chip', {
                                              current,
                                              choose
                                          })}
                                          onClick={() => !current && pile.open()}
                                      >
                                          {pile.title}
                                          {pile.count !== undefined && (
                                              <span className='board-sheet-count'>
                                                  {pile.count}
                                              </span>
                                          )}
                                      </button>
                                  );
                              })
                            : sheet.title}
                    </div>
                    <button
                        type='button'
                        aria-label={t('Close')}
                        title={t('Close')}
                        className='board-sheet-close'
                        onClick={() => sheet.close()}
                    >
                        <Icon icon={faXmark} />
                    </button>
                </div>
                <div
                    ref={bodyRef}
                    className={classNames('board-sheet-body', { hidden: strip })}
                    style={{ '--fit': String(fit) }}
                >
                    <div ref={setContent} />
                </div>
            </div>
        </div>
    );
};

// Piles open in a sheet along their owner's edge of the board, on phones and touch tablets
const SheetHost = () => {
    const { sheets, piles } = useSheetState();
    const [leaving, setLeaving] = useState({});
    const previous = useRef(sheets);
    const timers = useRef({});
    useLayoutEffect(() => {
        const before = previous.current;
        previous.current = sheets;
        const gone = Object.keys(before).filter((key) => !sheets[key]);
        const back = Object.keys(sheets).filter((key) => timers.current[key]);
        back.forEach((key) => {
            clearTimeout(timers.current[key]);
            delete timers.current[key];
        });
        if (gone.length === 0 && back.length === 0) {
            return;
        }
        setLeaving((current) => {
            const next = { ...current };
            back.forEach((key) => delete next[key]);
            gone.forEach((key) => {
                next[key] = before[key];
            });
            return next;
        });
        gone.forEach((key) => {
            timers.current[key] = setTimeout(
                () => {
                    delete timers.current[key];
                    setLeaving(({ [key]: done, ...rest }) => rest); // eslint-disable-line no-unused-vars
                },
                motionOff() ? 0 : slideTime
            );
        });
    }, [sheets]);
    useEffect(() => {
        const pending = timers.current;
        return () => Object.values(pending).forEach(clearTimeout);
    }, []);

    // A tap elsewhere closes the sheets
    const anyOpen = Object.keys(sheets).length > 0;
    const sheetsRef = useRef(sheets);
    sheetsRef.current = sheets;
    useEffect(() => {
        if (!anyOpen) {
            return;
        }
        let tap = null;
        const down = (event) => {
            tap = event.target.closest?.('[data-sheet], [data-sheet-opener], [data-carried]')
                ? null
                : { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
        };
        const up = (event) => {
            const start = tap;
            tap = null;
            if (
                start?.id === event.pointerId &&
                Math.hypot(event.clientX - start.x, event.clientY - start.y) < tapSlop &&
                event.timeStamp - start.at < tapTime
            ) {
                Object.values(sheetsRef.current).forEach((sheet) => sheet.close?.());
                // The tap only closes the sheets, rather than also clicking what was under it
                const swallow = (click) => {
                    click.preventDefault();
                    click.stopPropagation();
                };
                document.addEventListener('click', swallow, { capture: true, once: true });
                setTimeout(() => document.removeEventListener('click', swallow, true), tapTime);
            }
        };
        const cancel = () => {
            tap = null;
        };
        document.addEventListener('pointerdown', down, true);
        document.addEventListener('pointerup', up, true);
        document.addEventListener('pointercancel', cancel, true);
        return () => {
            document.removeEventListener('pointerdown', down, true);
            document.removeEventListener('pointerup', up, true);
            document.removeEventListener('pointercancel', cancel, true);
        };
    }, [anyOpen]);

    // A sheet just closed is still drawn before the effect above marks it as leaving, so it slides away
    const closing = Object.fromEntries(
        Object.entries(previous.current).filter(([key]) => !sheets[key])
    );
    const frames = { ...closing, ...leaving, ...sheets };
    return Object.entries(frames).map(([key, sheet]) => (
        <SheetFrame key={key} sheetKey={key} sheet={sheet} open={!!sheets[key]} piles={piles} />
    ));
};

export default SheetHost;
