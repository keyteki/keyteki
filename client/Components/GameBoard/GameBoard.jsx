import { DndContext, MouseSensor, pointerWithin, rectIntersection, useSensor } from '@dnd-kit/core';
import classNames from 'classnames';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import { gameSendMessage, gameTyping } from '../../redux/socketActions';
import CardBack from '../Decks/CardBack';
import CardZoom from './CardZoom';
import CarriedCard from './CarriedCard';
import ConnectionLost from './ConnectionLost';
import ConfirmDialog from '../Site/ConfirmDialog';
import { gameActionClass } from '../Site/GameActionButton';
import DropZoneTracker from './DropZoneTracker';
import Droppable from './Droppable';
import BoardOverlays from './Adaptive/BoardOverlays';
import FitRow from './Adaptive/FitRow';
import HandFan from './Adaptive/HandFan';
import { showsTide } from './Adaptive/adaptiveScale';
import IdentityStack from './Adaptive/IdentityStack';
import PromptBar from './Adaptive/PromptBar';
import ProphecyStack from './Adaptive/ProphecyStack';
import TideMarker from './Adaptive/TideMarker';
import PileCluster from './Adaptive/PileCluster';
import SheetHost from './Adaptive/SheetHost';
import { useAdaptivePage } from './Adaptive/useAdaptivePage';
import { LayoutProvider, useBoardLayout } from './Adaptive/useBoardLayout';
import { HoldTouchSensor, holdToDrag } from './HoldTouchSensor';
import { cardHoverStore } from './cardHoverStore';
import { installHoldPreview } from './holdPreview';
import { dragStore } from './dragStore';
import { boardZoom } from './boardZoom';
import { canDrop, slipDistance } from './dropTargets';
import { canShowDeckName, getMatchRecord, isSpectating, normalizePlayer } from './gameboardUtils';
import GameChat from './GameChat';
import { isFromBlockedUser } from './chatMessages';
import ReportDialog from '../Reports/ReportDialog';
import { useBlockedNames } from '../Reports/useBlockedNames';
import GameConfigurationModal from './GameConfigurationModal';
import PlayerBoard from './PlayerBoard';
import { findPendingAttachment, withoutPendingAttachment } from './pendingAttachment';
import { PopupHostContext } from './PopupContainer';
import PlayerStats from './PlayerStats';
import SquishableCardPanel from './SquishableCardPanel';
import { useHud } from '../../hud';
import { forgetBoard, showBoard } from '../../counterMemory';
import { captureCards, holdFlip, playPendingFlip, setDropOrigin } from '../../flip';
import { playAmber } from './amberFlight';
import { playForges } from './keyForge';
import { forgetFights, playFights } from './fightFlight';
import { useMotionEnabled } from '../../motion';
import { forgetShuffles, playShuffles } from '../../shuffle';
import GameClock from './GameClock';
import KeyboardShortcutsDialog from './KeyboardShortcutsDialog';
import { isShortcutEvent } from './keyboardShortcuts';
import { cardInPlayAt, createUnderHold, markUnderTarget } from './underHold';
import { useRenderCount } from '../../perf';

const hasDenseRow = (player) => {
    const cardsInPlay = player?.cardPiles?.cardsInPlay || [];
    const grouped = cardsInPlay.reduce((acc, card) => {
        const key = card.type || 'other';
        acc[key] = (acc[key] || 0) + 1;
        return acc;
    }, {});

    return Object.values(grouped).some((count) => count >= 6);
};

const areaOf = (collision) => {
    const rect = collision.data?.droppableContainer?.rect.current;
    return rect ? rect.width * rect.height : Infinity;
};

const useTargets = ['reap', 'action', 'fight'];

// The innermost drop zone under the pointer wins, so a pile's popup beats the board behind it
const detectCollisions = (args) => {
    const drag = args.active.data.current;
    if (drag?.source === 'play area' && !drag.manualMode) {
        // The hand and piles overlap the board, and would otherwise take a creature meant to reap
        return pointerWithin({
            ...args,
            droppableContainers: args.droppableContainers.filter((container) =>
                useTargets.includes(container.data.current?.source)
            )
        }).sort((a, b) => areaOf(a) - areaOf(b));
    }
    const underPointer = pointerWithin(args);
    return underPointer.length > 0
        ? underPointer.sort((a, b) => areaOf(a) - areaOf(b))
        : rectIntersection(args);
};

const spectatorMessages = ['chat'];

const autoScrollOptions = { layoutShiftCompensation: false };
const measuringOptions = { droppable: { frequency: 150 } };

const pointerOf = (event) => event.touches?.[0] ?? event;

const boardSettle = 1500;
const dropWait = 1500;

const waitWhereDropped = (uuid, source) => {
    const held = document.querySelector('[data-carried]');
    const copy = held?.firstElementChild;
    if (copy) {
        const { left, top, width, height } = held.getBoundingClientRect();
        setDropOrigin({ uuid, source, rect: { left, top, width, height }, faceNode: copy });
    }
};

export const GameBoard = () => {
    useRenderCount('GameBoard');
    const navigate = useNavigate();
    const cards = useSelector((state) => state.cards.cards);
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const user = useSelector((state) => state.account.user);

    useEffect(() => {
        if (!user) {
            navigate('/');
        }
    }, [navigate, user]);

    if (Object.values(cards).length === 0 || !currentGame?.started) {
        return (
            <div>
                <Trans>Waiting for server...</Trans>
            </div>
        );
    }

    if (!user) {
        return (
            <div>
                <Trans>You are not logged in, redirecting...</Trans>
            </div>
        );
    }

    const thisPlayer = currentGame.players[user.username] || Object.values(currentGame.players)[0];
    if (!thisPlayer) {
        return (
            <div>
                <Trans>Waiting for game to have players or close...</Trans>
            </div>
        );
    }

    return <Board cards={cards} currentGame={currentGame} user={user} />;
};

const Board = ({ cards, currentGame, user }) => {
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const [showMessages, setShowMessages] = useState(() => window.innerWidth > 768);
    const [newMessages, setNewMessages] = useState(0);
    const chatInputRef = useRef(null);
    const [showModal, setShowModal] = useState(false);
    const [carried, setCarried] = useState(null);
    const [settles, setSettles] = useState(0);
    const carriedRef = useRef(null);
    carriedRef.current = carried;
    const dropTimer = useRef(null);
    const motionEnabled = useMotionEnabled();
    const hud = useHud();
    const boardStyle = useMemo(() => ({ '--ui-scale': hud.interface }), [hud.interface]);

    const spectating = isSpectating(currentGame, user);
    const [reportTarget, setReportTarget] = useState();
    const blockedNames = useBlockedNames();
    const chatMessages = useMemo(
        () => currentGame.messages.filter((message) => !isFromBlockedUser(message, blockedNames)),
        [blockedNames, currentGame.messages]
    );
    const reportMessage = useCallback(
        (message) => setReportTarget({ ...message, source: 'game', inGame: true }),
        []
    );
    const sendGameMessage = useMemo(
        () =>
            (message, ...args) =>
                (!spectating || spectatorMessages.includes(message)) &&
                dispatch(gameSendMessage(message, ...args)),
        [dispatch, spectating]
    );

    // Track the chat panel's left edge so the from-chat zoomed card can be
    // positioned just to the left of the chat instead of covering it. We use
    // a callback ref + state so the effect re-runs whenever the chat element
    // actually mounts/unmounts (e.g. after the initial "Waiting for server"
    // early-return), not just when `showMessages` toggles.
    const [chatScrollEl, setChatScrollEl] = useState(null);
    useLayoutEffect(() => {
        if (!chatScrollEl) {
            return undefined;
        }
        const updateChatLeft = () => {
            const left = chatScrollEl.getBoundingClientRect().left;
            document.documentElement.style.setProperty('--chat-left', `${left}px`);
        };
        updateChatLeft();
        let observer;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(updateChatLeft);
            observer.observe(chatScrollEl);
        }
        window.addEventListener('resize', updateChatLeft);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', updateChatLeft);
        };
    }, [chatScrollEl]);

    const thisPlayer = normalizePlayer(
        currentGame.players[user.username] || Object.values(currentGame.players)[0]
    );
    const otherPlayer = normalizePlayer(
        Object.values(currentGame.players).find((player) => player.name !== thisPlayer.name)
    );
    const highDensity = hasDenseRow(thisPlayer) || hasDenseRow(otherPlayer);

    const boardClass = classNames('game-board', {
        spectating,
        'high-density': highDensity
    });
    const manualMode = currentGame.manualMode;
    const showDeckName = (isMe) => canShowDeckName(currentGame, isMe);
    const cardSize = user.settings.cardSize;
    const theirDeck = otherPlayer.deckData;
    const ourDeck = thisPlayer.deckData;
    const showTheirDeckName = showDeckName(false);
    const showOurDeckName = showDeckName(!spectating);
    const theirCardBack = useMemo(
        () => <CardBack deck={theirDeck} showDeckName={showTheirDeckName} zoom={false} />,
        [theirDeck, showTheirDeckName]
    );
    const ourCardBack = useMemo(
        () => <CardBack deck={ourDeck} showDeckName={showOurDeckName} zoom={false} />,
        [ourDeck, showOurDeckName]
    );

    const rootRef = useRef(null);
    const fitRef = useRef(null);
    const halfSize = !!user.settings.optionSettings?.useHalfSizedCards;
    const mode = useBoardLayout({
        containerRef: rootRef,
        fitRef,
        players: [thisPlayer, otherPlayer],
        cardScale: hud.cards,
        halfSize
    });
    const phone = mode !== 'wide';
    const portrait = mode === 'narrow';
    const short = mode === 'short';
    const tideShown = showsTide([thisPlayer, otherPlayer]);
    const [touchOnly] = useState(
        () =>
            !!window.matchMedia?.('(pointer: coarse)').matches &&
            !window.matchMedia?.('(any-pointer: fine)').matches
    );
    const popupHost = phone || touchOnly ? 'sheet' : 'panel';
    useAdaptivePage();

    // The chat covers the board on phones, so it starts closed there
    const wasPhone = useRef(false);
    useEffect(() => {
        if (phone && !wasPhone.current) {
            setShowMessages(false);
        }
        wasPhone.current = phone;
    }, [phone]);

    // Cards are memoised, so what they are given must keep its identity between states
    const selectCardRef = useRef(thisPlayer.selectCard);
    selectCardRef.current = thisPlayer.selectCard;

    const onCardClick = useCallback(
        (card) => {
            const cannotPlayCard =
                typeof card?.canPlay === 'boolean' &&
                !card.canPlay &&
                !card.selected &&
                !card.selectable;

            if (!card || card.unselectable || cannotPlayCard) {
                return;
            }

            if (selectCardRef.current && !card.selectable) {
                return;
            }

            sendGameMessage('cardClicked', card.uuid);
        },
        [sendGameMessage]
    );

    const onMenuItemClick = useCallback(
        (card, menuItem) => sendGameMessage('menuItemClick', card.uuid, menuItem),
        [sendGameMessage]
    );

    const mouseSensor = useSensor(MouseSensor, { activationConstraint: { distance: 10 } });
    const touchSensor = useSensor(HoldTouchSensor, { activationConstraint: holdToDrag });
    const sensors = useMemo(() => [mouseSensor, touchSensor], [mouseSensor, touchSensor]);

    const onDragStart = useCallback((event) => {
        const data = event.active.data.current;
        const surface = event.activatorEvent.target
            ?.closest?.('.card-frame')
            ?.querySelector('.game-card');
        if (!data?.card || !surface) {
            return;
        }

        const pointer = pointerOf(event.activatorEvent);
        const rect = surface.getBoundingClientRect();
        const start = { x: pointer.clientX, y: pointer.clientY };
        setCarried({
            uuid: data.card.uuid,
            surface,
            start,
            grab: {
                x: start.x - rect.left,
                y: start.y - rect.top,
                width: rect.width,
                height: rect.height
            }
        });
        dragStore.start(data);
        draggedRef.current = data;
    }, []);

    const draggedRef = useRef(null);
    const underRef = useRef(null);
    const underHold = useMemo(
        () =>
            createUnderHold({
                onArm: (uuid) => {
                    underRef.current = uuid;
                    markUnderTarget(uuid);
                }
            }),
        []
    );
    const carrying = !!carried;
    useEffect(() => {
        if (!carrying || !draggedRef.current?.manualMode) {
            return;
        }
        const onPointerMove = (event) => {
            const point = { x: event.clientX, y: event.clientY };
            underHold.track(point, cardInPlayAt(point, draggedRef.current?.card.uuid));
        };
        window.addEventListener('pointermove', onPointerMove);
        return () => window.removeEventListener('pointermove', onPointerMove);
    }, [carrying, underHold]);

    const finishCarrying = useCallback(() => {
        clearTimeout(dropTimer.current);
        setCarried(null);
        dragStore.finish();
        draggedRef.current = null;
        underHold.reset();
    }, [underHold]);

    const putBack = useCallback(() => {
        captureCards();
        finishCarrying();
        setSettles((count) => count + 1);
    }, [finishCarrying]);

    const onDragEnd = useCallback(
        (event) => {
            const data = event.active.data.current;
            const { source: target, at } = event.over?.data.current ?? {};
            // The card can leave its pile while it is being dragged, which empties the drag's data
            if (!data?.card) {
                finishCarrying();
                return;
            }

            const under = data.manualMode ? underRef.current : null;
            waitWhereDropped(data.card.uuid, data.source);
            // A creature let go almost where it was picked up was more likely a slipped hold than a reap
            const moved = Math.hypot(event.delta.x, event.delta.y);
            const slipped = data.source === 'play area' && !data.manualMode && moved < slipDistance;
            if (slipped || (!under && !canDrop({ ...data, target, at }))) {
                putBack();
                return;
            }

            setCarried((current) => current && { ...current, dropped: true });
            dropTimer.current = setTimeout(putBack, dropWait);
            sendGameMessage(
                'drop',
                data.card.uuid,
                data.source,
                under ? 'under' : target,
                under ?? at ?? null
            );
        },
        [finishCarrying, putBack, sendGameMessage]
    );

    const onDragCancel = useCallback(
        (event) => {
            const data = event.active.data.current;
            if (data?.card) {
                waitWhereDropped(data.card.uuid, data.source);
            }
            putBack();
        },
        [putBack]
    );

    useLayoutEffect(() => {
        holdFlip(boardSettle);
        const timer = setTimeout(showBoard, boardSettle);
        return () => {
            clearTimeout(timer);
            clearTimeout(dropTimer.current);
            forgetBoard();
            forgetShuffles();
            forgetFights();
        };
    }, []);

    useEffect(() => installHoldPreview(), []);

    useLayoutEffect(() => {
        document.documentElement.dataset.motion = motionEnabled ? 'on' : 'off';
        return () => delete document.documentElement.dataset.motion;
    }, [motionEnabled]);

    const players = currentGame.players;
    const playersBefore = useRef(players);
    const fights = useRef(null);
    fights.current = currentGame.fights;
    useLayoutEffect(() => {
        if (carriedRef.current?.dropped) {
            finishCarrying();
        }
        playForges(playersBefore.current, players, playAmber(playersBefore.current, players));
        playFights(playersBefore.current, players, fights.current);
        playersBefore.current = players;
        playPendingFlip();
        playShuffles(players);
        cardHoverStore.refresh();
    }, [players, finishCarrying]);

    useLayoutEffect(() => {
        if (settles > 0) {
            playPendingFlip();
        }
    }, [settles]);

    const sendChatMessage = (message) => {
        sendGameMessage('chat', message);
    };

    const typingSentAt = useRef(0);
    const onChatTyping = useCallback(() => {
        const now = Date.now();
        if (now - typingSentAt.current > 2000) {
            typingSentAt.current = now;
            dispatch(gameTyping());
        }
    }, [dispatch]);

    const onClickTide = () => {
        sendGameMessage('clickTide');
    };

    const onClickProphecy = (card) => {
        sendGameMessage('clickProphecy', card.uuid);
    };

    const onCommand = (command, arg, uuid, method) => {
        sendGameMessage(command, arg, uuid, method);
    };

    const onOptionSettingToggle = (option, value) => {
        sendGameMessage('toggleOptionSetting', option, value);
    };

    const onMuteClick = () => {
        sendGameMessage('toggleMuteSpectators');
    };

    const onSettingsClick = () => {
        setShowModal(true);
    };

    const onMessagesClick = useCallback((event) => {
        event?.preventDefault?.();
        setShowMessages((show) => !show);
    }, []);

    const [showShortcuts, setShowShortcuts] = useState(false);
    const [confirmClaim, setConfirmClaim] = useState(false);
    const [chatFocusAsked, setChatFocusAsked] = useState(0);
    useEffect(() => {
        if (!hud.keyboardShortcuts) {
            return;
        }
        const onKeyDown = (event) => {
            if (!isShortcutEvent(event)) {
                return;
            }
            if (event.key === 'Enter') {
                event.preventDefault();
                setShowMessages(true);
                setChatFocusAsked((asked) => asked + 1);
            } else if (event.key === '?') {
                event.preventDefault();
                setShowShortcuts(true);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [hud.keyboardShortcuts]);
    useEffect(() => {
        if (chatFocusAsked) {
            chatInputRef.current?.focus({ preventScroll: true });
        }
    }, [chatFocusAsked]);

    const onManualModeClick = () => {
        sendGameMessage('toggleManualMode');
    };

    const sortedHand = useMemo(
        () =>
            [...(withoutPendingAttachment(thisPlayer.cardPiles.hand) || [])].sort((a, b) =>
                (a.printedHouse || '').localeCompare(b.printedHouse || '')
            ),
        [thisPlayer.cardPiles.hand]
    );

    const pilePropsOf = (player, isMe, cardBack, side) => ({
        cardBack,
        hasActiveHouse: isMe && Boolean(player.activeHouse),
        houses: player.houses,
        isMe,
        isSpectating: spectating,
        manualMode,
        onCardClick,
        onMenuItemClick,
        onMouseOut: cardHoverStore.clear,
        onMouseOver: cardHoverStore.show,
        playerName: player.user?.username ?? player.name,
        popupLocation: side,
        size: cardSize,
        spectating
    });

    const ourHand = (
        <Droppable source='hand' className='w-full'>
            <SquishableCardPanel
                cards={sortedHand}
                className='hand'
                groupVisibleCards
                cardBack={ourCardBack}
                manualMode={manualMode}
                maxCards={10}
                fitWidth
                onCardClick={onCardClick}
                onMouseOut={cardHoverStore.clear}
                onMouseOver={cardHoverStore.show}
                source='hand'
                title={t('Hand')}
                cardSize={cardSize}
                hasActiveHouse={Boolean(thisPlayer.activeHouse)}
                isMe
                isSpectating={spectating}
            />
        </Droppable>
    );

    const renderSide = (player, side) => {
        const isMe = side === 'bottom' && !spectating;
        const cardBack = side === 'top' ? theirCardBack : ourCardBack;
        const name = player.user?.username ?? player.name;
        const absent = !name;
        const strip = (
            <div
                data-region='strip'
                className={classNames('board-strip', side)}
                style={{ '--fit': 'var(--pile-fit)' }}
            >
                <IdentityStack
                    player={player}
                    absent={absent}
                    cardBack={cardBack}
                    showDeckName={showDeckName(isMe)}
                    showAccolades={user.settings?.optionSettings?.showAccolades !== false}
                    onMouseOver={cardHoverStore.show}
                    onMouseOut={cardHoverStore.clear}
                />
                {!absent && (
                    <ProphecyStack
                        player={player}
                        isController={isMe}
                        pileProps={pilePropsOf(player, isMe, cardBack, side)}
                        manualMode={manualMode}
                        onCardClick={onCardClick}
                        onClickProphecy={onClickProphecy}
                        onMenuItemClick={onMenuItemClick}
                        onMouseOver={cardHoverStore.show}
                        onMouseOut={cardHoverStore.clear}
                    />
                )}
                {absent ? null : !isMe ? (
                    <HandFan
                        cards={withoutPendingAttachment(player.cardPiles.hand) || []}
                        playerName={name}
                        cardBack={cardBack}
                        size={cardSize}
                        onCardClick={onCardClick}
                        onMouseOver={cardHoverStore.show}
                        onMouseOut={cardHoverStore.clear}
                    />
                ) : (
                    !portrait && (
                        <div className='board-hand' style={{ '--fit': 'var(--hand-fit)' }}>
                            {ourHand}
                        </div>
                    )
                )}
                {!absent && (
                    <div className='ml-auto flex shrink-0'>
                        <PileCluster
                            player={player}
                            isMe={isMe}
                            pileProps={pilePropsOf(player, isMe, cardBack, side)}
                            promptedPiles={thisPlayer.promptedPiles}
                        />
                    </div>
                )}
            </div>
        );
        const play = (
            <div data-region='play' className='board-play' style={{ '--fit': 'var(--card-fit)' }}>
                {!phone && side === 'bottom' && (
                    <div data-region='prompt-float' className={boardZoom}>
                        {prompt('panel')}
                    </div>
                )}
                <PlayerBoard
                    cardBack={cardBack}
                    cardsInPlay={player.cardPiles.cardsInPlay}
                    hasActiveHouse={Boolean(thisPlayer.activeHouse)}
                    inline={short}
                    isMe={isMe}
                    isSpectating={spectating}
                    manualMode={isMe && manualMode}
                    onCardClick={onCardClick}
                    onMenuItemClick={onMenuItemClick}
                    onMouseOut={cardHoverStore.clear}
                    onMouseOver={cardHoverStore.show}
                    owner={name}
                    pendingAttachment={findPendingAttachment(player.cardPiles.hand)}
                    rowDirection={side === 'top' ? 'reverse' : 'default'}
                    tide={player.stats?.tide}
                    user={user}
                />
            </div>
        );

        return (
            <div
                data-side={side}
                data-player={name}
                data-flip-owner={name}
                className={classNames('board-side', side)}
            >
                {side === 'top' ? strip : play}
                {side === 'top' ? play : strip}
            </div>
        );
    };

    const statsProps = (player, isMe) => ({
        activeHouse: player.activeHouse,
        activePlayer: player.activePlayer,
        deck: player.deckData,
        houses: player.houses,
        manualMode,
        onMouseOut: cardHoverStore.clear,
        onMouseOver: cardHoverStore.show,
        showDeckName: showDeckName(isMe),
        stats: player.stats,
        user: player.user
    });

    const topBar = (
        <FitRow className='board-bar top'>
            <PlayerStats {...statsProps(otherPlayer, false)} aside={<GameClock />} />
        </FitRow>
    );

    const bottomBar = (
        <FitRow className='board-bar bottom' data-chat-anchor=''>
            <PlayerStats
                {...statsProps(thisPlayer, !spectating)}
                matchRecord={getMatchRecord(thisPlayer, otherPlayer)}
                muteSpectators={currentGame.muteSpectators}
                numMessages={newMessages}
                onManualModeClick={onManualModeClick}
                onMessagesClick={onMessagesClick}
                onMuteClick={onMuteClick}
                onSettingsClick={onSettingsClick}
                onShortcutsClick={hud.keyboardShortcuts ? () => setShowShortcuts(true) : undefined}
                showControls={!spectating && manualMode}
                showManualMode={!spectating}
                showMessages
            />
        </FitRow>
    );

    const selectedCount = [thisPlayer, otherPlayer].reduce(
        (count, player) =>
            count +
            Object.values(player?.cardPiles || {})
                .flat()
                .flatMap((card) => [card, ...(card.upgrades || [])])
                .filter((card) => card?.selected).length,
        0
    );
    const canClaimWin =
        !spectating && !!otherPlayer && currentGame.abandonedBy === otherPlayer.name;
    // A claim withdrawn while its dialog is open must not bring the dialog back with the next one
    if (confirmClaim && !canClaimWin) {
        setConfirmClaim(false);
    }
    const prompt = (mode) => (
        <PromptBar
            mode={mode}
            phase={thisPlayer.phase}
            promptTitle={spectating ? undefined : thisPlayer.promptTitle}
            promptText={thisPlayer.menuTitle}
            buttons={spectating ? [] : thisPlayer.buttons}
            controls={spectating ? [] : thisPlayer.controls}
            selecting={!spectating && thisPlayer.selectCard}
            selectedCount={selectedCount}
            spectating={spectating}
            cards={cards}
            forcePassAvailable={
                !spectating && currentGame.forcePassAvailable && !thisPlayer.activePlayer
            }
            onForcePass={() => sendGameMessage('forcePass')}
            onButtonClick={onCommand}
            onMouseOver={cardHoverStore.show}
            onMouseOut={cardHoverStore.clear}
            showLog={phone && !showMessages}
        >
            {canClaimWin && (
                <button
                    type='button'
                    className={classNames(gameActionClass(false), 'prompt-chip')}
                    onClick={() => setConfirmClaim(true)}
                >
                    {t('Claim Win')}
                </button>
            )}
        </PromptBar>
    );

    const chat = (
        <GameChat
            key='gamechat'
            isOpen={showMessages}
            onToggle={onMessagesClick}
            messages={chatMessages}
            onReport={reportMessage}
            onCardMouseOut={cardHoverStore.clearOnceMoved}
            onCardMouseOver={cardHoverStore.show}
            onSendChat={sendChatMessage}
            onTyping={onChatTyping}
            muted={spectating && currentGame.muteSpectators}
            inputRef={chatInputRef}
            onUnreadChange={setNewMessages}
            drawerRef={setChatScrollEl}
            animate
        />
    );

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={detectCollisions}
            autoScroll={autoScrollOptions}
            measuring={measuringOptions}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={onDragCancel}
        >
            <DropZoneTracker />
            <PopupHostContext.Provider value={popupHost}>
                <LayoutProvider value={mode}>
                    <div
                        ref={rootRef}
                        className={classNames(boardClass, 'board-root')}
                        data-layout={mode}
                        data-tide={tideShown ? '' : undefined}
                        style={boardStyle}
                    >
                        <BoardOverlays
                            thisPlayer={thisPlayer}
                            otherPlayer={otherPlayer}
                            spectating={spectating}
                            onButtonClick={(button) =>
                                onCommand(button.command, button.arg, button.uuid, button.method)
                            }
                        />
                        {showModal && (
                            <GameConfigurationModal
                                optionSettings={thisPlayer.optionSettings}
                                onOptionSettingToggle={onOptionSettingToggle}
                                onClose={() => setShowModal(false)}
                            />
                        )}
                        {short && (
                            <aside
                                data-region='prompt-column'
                                className={`${boardZoom} board-column`}
                            >
                                {prompt('column')}
                            </aside>
                        )}
                        <div className='board-main'>
                            {topBar}
                            <div
                                ref={fitRef}
                                data-board-scroll=''
                                data-clips=''
                                className='board-scroll'
                            >
                                <div
                                    className={classNames('board-atmosphere-overlay', {
                                        dense: highDensity
                                    })}
                                />
                                {renderSide(otherPlayer, 'top')}
                                <div className='board-midline'>
                                    {tideShown && (
                                        <TideMarker
                                            tide={thisPlayer.stats.tide}
                                            canRaise={
                                                !spectating &&
                                                Boolean(thisPlayer.activeHouse) &&
                                                thisPlayer.canRaiseTide
                                            }
                                            onRaise={onClickTide}
                                            onMouseOver={cardHoverStore.show}
                                            onMouseOut={cardHoverStore.clear}
                                        />
                                    )}
                                </div>
                                {renderSide(thisPlayer, 'bottom')}
                                {portrait && !spectating && (
                                    <div
                                        data-region='hand-tray'
                                        className='board-hand-tray'
                                        style={{ '--fit': 'var(--hand-fit)' }}
                                    >
                                        {ourHand}
                                    </div>
                                )}
                            </div>
                            {bottomBar}
                            {portrait && (
                                <div className={`${boardZoom} board-dock`}>{prompt('dock')}</div>
                            )}
                        </div>
                        {chat}
                        {popupHost === 'sheet' && <SheetHost />}
                        <CardZoom />
                    </div>
                </LayoutProvider>
            </PopupHostContext.Provider>
            {carried && <CarriedCard key={carried.uuid} {...carried} />}
            <ConnectionLost />
            <ConfirmDialog
                isOpen={confirmClaim}
                onOpenChange={setConfirmClaim}
                title={t('Claim the win?')}
                message={t(
                    'Your opponent has kept the game waiting too long. Claiming records a win for you and a loss for them.'
                )}
                okLabel={t('Claim Win')}
                cancelLabel={t('Keep waiting')}
                onOk={() => sendGameMessage('claimWin')}
            />
            <KeyboardShortcutsDialog
                isOpen={showShortcuts}
                onClose={() => setShowShortcuts(false)}
            />
            {reportTarget && (
                <ReportDialog target={reportTarget} onClose={() => setReportTarget(undefined)} />
            )}
        </DndContext>
    );
};

GameBoard.displayName = 'GameBoard';

export default GameBoard;
