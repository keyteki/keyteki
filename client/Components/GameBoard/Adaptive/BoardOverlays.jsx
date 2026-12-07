import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import { motionSettingOff } from '../../../flip';
import { useOverlays } from '../../../hud';
import IdentityCardImage from '../../Decks/IdentityCardImage';
import Icon from '../../Icon';
import { useGameExit } from '../../Navigation/GameContextMenu';
import UserAvatar from '../../Site/UserAvatar';
import { formatTime, timeOf } from '../clockTime';
import { KeyImages } from '../Keys';
import { useLayoutMode } from './useBoardLayout';

const fadeTime = 250;
const endPrompts = ['Game Won', 'Game over'];
const startSeconds = 8;

const replayListeners = new Set();
export const replayEndOverlay = () => replayListeners.forEach((listener) => listener());

const seenKey = (gameId) => `board-overlays:${gameId}`;
const readSeen = (gameId) => {
    try {
        return new Set(JSON.parse(sessionStorage.getItem(seenKey(gameId)) || '[]'));
    } catch {
        return new Set();
    }
};
const markSeen = (gameId, key) => {
    const seen = readSeen(gameId);
    seen.add(key);
    try {
        sessionStorage.setItem(seenKey(gameId), JSON.stringify([...seen]));
    } catch {
        // Remembering is a nicety: without it a refresh shows the overlay again
    }
};

const still = () => document.hidden || motionSettingOff();
const after = (delay) => ({ '--after-delay': `${delay}ms` });
const nameOf = (player) => player?.user?.username ?? player?.name;
const textOf = (value) => (value && typeof value === 'object' ? value.text : value);

const reasons = {
    keys: 'Forged three keys',
    concede: 'Their opponent conceded',
    clock: 'Their opponent ran out of time',
    'keys after time': 'Most keys when time was called',
    'amber after time': 'Most Æmber when time was called',
    'chains after time': 'Fewest chains when time was called',
    'creatures after time': 'Most creatures when time was called',
    'first player after time': 'First player when time was called'
};

const useOverlayQueue = ({ gameId, setup, ready, winner, enabled }) => {
    const [current, setCurrent] = useState(null);
    const offered = useRef(new Set());

    useEffect(() => setCurrent(null), [gameId]);

    const offer = useCallback(
        (key) => {
            const gameKey = `${gameId}:${key}`;
            if (!gameId || offered.current.has(gameKey) || readSeen(gameId).has(key)) {
                return;
            }
            offered.current.add(gameKey);
            setCurrent((shown) => (shown?.key === 'over' ? shown : { key }));
        },
        [gameId]
    );

    useEffect(() => {
        if (enabled && setup && ready) {
            offer('start');
        }
    }, [enabled, setup, ready, offer]);

    useEffect(() => {
        if (enabled && winner) {
            offer('over');
        }
    }, [enabled, winner, offer]);

    useEffect(() => {
        if (!enabled || !winner) {
            return;
        }
        const replay = () => setCurrent({ key: 'over' });
        replayListeners.add(replay);
        return () => replayListeners.delete(replay);
    }, [enabled, winner]);

    const done = useCallback(
        (closing) => {
            if (!closing) {
                return;
            }
            markSeen(gameId, closing.key);
            setCurrent((shown) => (shown === closing ? null : shown));
        },
        [gameId]
    );

    return { current, done };
};

const Heading = ({ className, style, children }) => (
    <div
        style={style}
        className={classNames(
            'text-center font-display font-semibold [text-shadow:0_2px_10px_#000]',
            className
        )}
    >
        {children}
    </div>
);

const OverlayButton = ({ primary = false, disabled = false, onPress, children }) => (
    <button
        type='button'
        onClick={onPress}
        disabled={disabled}
        className={classNames(
            'pointer-events-auto rounded-sm border border-gold px-4 py-1.5 text-sm font-semibold text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50',
            primary ? 'bg-gold/25 enabled:hover:bg-gold/35' : 'bg-panel/80 enabled:hover:bg-quiet'
        )}
    >
        {children}
    </button>
);

const TimedButton = ({ seconds, delay, onPress, children }) => {
    const wait = still() ? 0 : delay;
    useEffect(() => {
        const timer = setTimeout(onPress, wait + seconds * 1000);
        return () => clearTimeout(timer);
    }, [seconds, wait, onPress]);
    return (
        <button
            type='button'
            onClick={onPress}
            className='pointer-events-auto relative min-w-36 overflow-hidden rounded-sm border border-gold bg-panel/90 px-6 py-1.5 text-sm font-semibold text-ink'
        >
            <span
                aria-hidden
                className='absolute inset-0 origin-left bg-gold/30'
                style={{ animation: `overlay-timer ${seconds}s linear ${wait}ms both` }}
            />
            <span className='relative'>{children}</span>
        </button>
    );
};

// The identity card's width, from the height left once the rest of the overlay is placed
const cardWidth = (fixedRem, rows, portrait) =>
    `min(${
        portrait ? 80 : 40
    }vw, clamp(9rem, calc((100dvh - ${fixedRem}rem) / ${rows} * 1.4), 19rem))`;

const Seat = ({ player, you, delay, won, lost, width, children }) => {
    const user = useSelector((state) => state.account.user);
    const deck = player.deckData;
    const name = nameOf(player);
    return (
        <div
            className={classNames(
                'overlay-after flex min-w-0 max-w-full flex-col items-center gap-2 transition-[filter,opacity] duration-500',
                { 'opacity-60 grayscale-[0.6]': lost }
            )}
            style={after(delay)}
        >
            <div className='flex min-w-0 max-w-full items-center gap-2' title={name}>
                <span
                    className={classNames(
                        'flex shrink-0 rounded-full shadow-[0_4px_10px_rgba(0,0,0,0.6)]',
                        won ? 'ring-2 ring-gold' : 'ring-1 ring-ink-faint'
                    )}
                >
                    <UserAvatar username={name} avatar={player.user?.avatar} className='h-9 w-9' />
                </span>
                <span
                    className={classNames(
                        'min-w-0 truncate font-display text-xl font-semibold [text-shadow:0_2px_8px_#000]',
                        you ? 'text-gold' : 'text-ink'
                    )}
                >
                    {name}
                </span>
            </div>
            {deck?.name && (
                <div
                    style={{ width }}
                    className={classNames(
                        'aspect-[7/5] overflow-hidden rounded-md shadow-[0_8px_22px_rgba(0,0,0,0.7)] [&_canvas]:block [&_canvas]:h-full! [&_canvas]:w-full!',
                        { 'ring-2 ring-gold': won }
                    )}
                    title={deck.name}
                >
                    <IdentityCardImage
                        deck={deck}
                        size='normal'
                        showAccolades={user?.settings?.optionSettings?.showAccolades !== false}
                    />
                </div>
            )}
            {children}
        </div>
    );
};

const Versus = ({ delay }) => (
    <div
        className='overlay-stamp shrink-0 font-display text-5xl font-semibold text-gold [text-shadow:0_0_24px_rgba(240,168,48,0.6),0_4px_0_#5a3c08]'
        style={{ animationDelay: `${delay}ms` }}
    >
        VS
    </div>
);

const Start = ({ players, me, portrait, onClose }) => {
    const { t } = useTranslation();
    const ordered = portrait ? [...players].reverse() : players;
    const landed = 150 + players.length * 250;
    return (
        <div className='flex h-full w-full flex-col items-center justify-center-safe gap-5 overflow-y-auto p-4'>
            <Heading className='overlay-after text-2xl text-gold' style={after(0)}>
                {t('The game begins')}
            </Heading>
            <div
                className={classNames(
                    'flex w-full items-center justify-center',
                    portrait ? 'flex-col gap-5' : 'gap-10'
                )}
            >
                {ordered.map((player, index) => (
                    <React.Fragment key={nameOf(player)}>
                        {index === 1 && <Versus delay={landed} />}
                        <Seat
                            player={player}
                            you={player === me}
                            delay={150 + players.indexOf(player) * 250}
                            width={portrait ? cardWidth(18, 2, true) : cardWidth(11, 1, false)}
                        />
                    </React.Fragment>
                ))}
            </div>
            <div className='overlay-after' style={after(landed + 300)}>
                <TimedButton seconds={startSeconds} delay={landed + 300} onPress={onClose}>
                    {t('Begin')}
                </TimedButton>
            </div>
        </div>
    );
};

const ForgedKeys = ({ keys }) => (
    <div className='flex gap-1'>
        {['red', 'blue', 'yellow'].map((colour) => (
            <img
                key={colour}
                src={keys?.[colour] ? KeyImages[colour].forged : KeyImages[colour].unforged}
                alt=''
                className={classNames('h-8', { 'opacity-50': !keys?.[colour] })}
            />
        ))}
    </div>
);

const Over = ({ players, me, portrait, game, question, buttons, onButtonClick, onClose }) => {
    const { t } = useTranslation();
    const { requestLeave, confirmDialog } = useGameExit();
    const winner = players.find((player) => nameOf(player) === game.winner);
    const iWon = !!me && me === winner;
    const title = !me ? t('Game over') : iWon ? t('Victory') : t('Defeat');
    const ordered = [...players].sort((a, b) => Number(b === winner) - Number(a === winner));
    const reason = reasons[game.winReason];
    const startedAt = timeOf(game.startedAt);
    const finishedAt = timeOf(game.finishedAt);
    const played =
        startedAt && finishedAt
            ? formatTime(Math.floor(Math.max(0, finishedAt - startedAt) / 1000))
            : null;
    const landed = 600;
    const press = (button) => {
        onButtonClick(button);
        onClose();
    };

    return (
        <div className='flex h-full w-full flex-col items-center justify-center-safe gap-4 overflow-y-auto p-4 text-center'>
            <div className='flex max-w-full flex-col items-center gap-1.5'>
                <div
                    className={classNames(
                        'overlay-stamp font-display text-5xl font-semibold [text-shadow:0_0_24px_rgba(240,168,48,0.45),0_4px_0_#000]',
                        me && !iWon ? 'text-danger' : 'text-gold'
                    )}
                    style={{ animationDelay: '150ms' }}
                >
                    {title}
                </div>
                {winner && (
                    <Heading className='overlay-after text-xl text-ink' style={after(450)}>
                        {iWon
                            ? t('You win the game')
                            : t('{{player}} wins the game', { player: nameOf(winner) })}
                    </Heading>
                )}
                {(reason || played) && (
                    <div
                        className='overlay-after text-sm text-ink-dim [text-shadow:0_1px_4px_#000]'
                        style={after(550)}
                    >
                        {[reason && t(reason), played && t('Played for {{time}}', { time: played })]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                )}
            </div>
            <div
                className={classNames(
                    'flex w-full items-center justify-center',
                    portrait ? 'flex-col gap-5' : 'gap-16'
                )}
            >
                {ordered.map((player) => (
                    <Seat
                        key={nameOf(player)}
                        player={player}
                        you={player === me}
                        delay={player === winner ? landed : landed - 250}
                        won={player === winner}
                        lost={!!winner && player !== winner}
                        width={portrait ? cardWidth(27, 2, true) : cardWidth(21, 1, false)}
                    >
                        <div className='flex items-center gap-3 rounded-full border border-edge bg-panel/90 px-3 py-0.5'>
                            <ForgedKeys keys={player.stats?.keys} />
                            <span
                                className='flex items-center gap-1 font-[Bombardier,serif] text-2xl leading-none text-ink'
                                title={t('Amber')}
                            >
                                {player.stats?.amber ?? 0}
                                <span className='stat-image amber' />
                            </span>
                        </div>
                    </Seat>
                ))}
            </div>
            {question && (
                <div className='overlay-after text-base font-semibold text-ink [text-shadow:0_1px_4px_#000]'>
                    {t(question.text ?? question, question.values)}
                </div>
            )}
            <div
                className='overlay-after flex flex-wrap justify-center gap-2'
                style={after(landed + 400)}
            >
                {buttons.map((button) => (
                    <OverlayButton
                        key={button.arg}
                        primary={button.arg === 'rematch-same-decks'}
                        disabled={button.disabled}
                        onPress={() => press(button)}
                    >
                        {t(button.text)}
                    </OverlayButton>
                ))}
                <OverlayButton primary={buttons.length === 0} onPress={onClose}>
                    {t('View the board')}
                </OverlayButton>
            </div>
            <button
                type='button'
                onClick={requestLeave}
                className='overlay-after pointer-events-auto flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-semibold text-danger [text-shadow:0_1px_4px_#000] hover:underline'
                style={after(landed + 550)}
            >
                <Icon icon={faRightFromBracket} />
                {t('Leave Game')}
            </button>
            {confirmDialog}
        </div>
    );
};

const BoardOverlays = ({ thisPlayer, otherPlayer, spectating, onButtonClick }) => {
    const { t } = useTranslation();
    const game = useSelector((state) => state.lobby.currentGame);
    const enabled = useOverlays();
    const portrait = useLayoutMode() === 'narrow';
    const players = [thisPlayer, otherPlayer].filter((player) => nameOf(player));
    const { current, done } = useOverlayQueue({
        gameId: game?.id,
        setup: game?.currentPhase === 'setup',
        ready: players.length === 2 && players.every((player) => player.deckData?.name),
        winner: game?.winner,
        enabled
    });
    const [closing, setClosing] = useState(null);
    const closeTimer = useRef(null);
    const fading = closing !== null && closing === current;
    const close = useCallback(() => {
        if (!current) {
            return;
        }
        const closingOverlay = current;
        setClosing(closingOverlay);
        clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(
            () => {
                closeTimer.current = null;
                setClosing((shown) => (shown === closingOverlay ? null : shown));
                done(closingOverlay);
            },
            still() ? 0 : fadeTime
        );
    }, [current, done]);
    useEffect(() => () => clearTimeout(closeTimer.current), []);

    if (!enabled || !current || players.length < 2) {
        return null;
    }
    const me = spectating ? null : thisPlayer;
    const prompt = me ? textOf(thisPlayer.promptTitle) : undefined;
    // 'Game over' is a rematch or continue request waiting on an answer
    const buttons = endPrompts.includes(prompt) ? thisPlayer.buttons ?? [] : [];
    const question = prompt === 'Game over' ? thisPlayer.menuTitle : null;

    return createPortal(
        <div
            data-board-overlay={current.key}
            data-board-surface=''
            role='dialog'
            aria-modal='true'
            aria-label={current.key === 'start' ? t('The game begins') : t('Game over')}
            className={classNames(
                'overlay-root fixed inset-0 z-[440] text-ink transition-opacity ease-out',
                { 'opacity-0': fading }
            )}
            style={{ transitionDuration: `${fadeTime}ms` }}
        >
            <div
                className='overlay-dim absolute inset-0 bg-panel/90 backdrop-blur-[3px]'
                style={{
                    backgroundImage:
                        'radial-gradient(ellipse 65% 55% at 50% 50%, rgba(0,0,0,0.6), transparent 80%)'
                }}
            />
            <div className='absolute inset-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]'>
                {current.key === 'start' ? (
                    <Start players={players} me={me} portrait={portrait} onClose={close} />
                ) : (
                    <Over
                        players={players}
                        me={me}
                        portrait={portrait}
                        game={game}
                        question={question}
                        buttons={buttons}
                        onButtonClick={onButtonClick}
                        onClose={close}
                    />
                )}
            </div>
        </div>,
        document.body
    );
};

export default BoardOverlays;
