import { DndContext, MouseSensor, pointerWithin, rectIntersection, useSensor } from '@dnd-kit/core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import { gameSendMessage } from '../../redux/socketActions';
import CardBack from '../Decks/CardBack';
import Icon from '../Icon';
import ActivePlayerPrompt from './ActivePlayerPrompt';
import CardZoom from './CardZoom';
import CarriedCard from './CarriedCard';
import ConnectionLost from './ConnectionLost';
import DropZoneTracker from './DropZoneTracker';
import Droppable from './Droppable';
import FitRow from './Adaptive/FitRow';
import HandFan from './Adaptive/HandFan';
import IdentityStack from './Adaptive/IdentityStack';
import PileCluster from './Adaptive/PileCluster';
import { useAdaptivePage } from './Adaptive/useAdaptivePage';
import { LayoutProvider, useBoardLayout } from './Adaptive/useBoardLayout';
import { HoldTouchSensor, holdToDrag } from './HoldTouchSensor';
import { cardHoverStore } from './cardHoverStore';
import { dragStore } from './dragStore';
import { boardZoom } from './boardZoom';
import { canDrop } from './dropTargets';
import { canShowDeckName, getMatchRecord, isSpectating, normalizePlayer } from './gameboardUtils';
import GameChat from './GameChat';
import GameConfigurationModal from './GameConfigurationModal';
import PlayerBoard from './PlayerBoard';
import PlayerStats from './PlayerStats';
import ReferenceCardPane from './ReferenceCardPane';
import SquishableCardPanel from './SquishableCardPanel';
import { interfaceScaleOf, useInterfaceSize } from '../../hud';
import { forgetBoard, showBoard } from '../../counterMemory';
import { captureCards, holdFlip, playPendingFlip, setDropOrigin } from '../../flip';
import { useMotionEnabled } from '../../motion';
import { forgetShuffles, playShuffles } from '../../shuffle';
import TimeLimitClock from './TimeLimitClock';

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

// The innermost drop zone under the pointer wins, so a pile's popup beats the board behind it
const detectCollisions = (args) => {
    const underPointer = pointerWithin(args);
    return underPointer.length > 0
        ? underPointer.sort((a, b) => areaOf(a) - areaOf(b))
        : rectIntersection(args);
};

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
    const { t, i18n } = useTranslation();
    const [showMessages, setShowMessages] = useState(true);
    const [lastMessageCount, setLastMessageCount] = useState(0);
    const [newMessages, setNewMessages] = useState(0);
    const [showModal, setShowModal] = useState(false);
    const [carried, setCarried] = useState(null);
    const [settles, setSettles] = useState(0);
    const carriedRef = useRef(null);
    carriedRef.current = carried;
    const dropTimer = useRef(null);
    const motionEnabled = useMotionEnabled();
    const interfaceSize = useInterfaceSize();
    const boardStyle = useMemo(
        () => ({ '--ui-scale': interfaceScaleOf(interfaceSize) }),
        [interfaceSize]
    );

    const currentMessageCount = currentGame ? currentGame.messages.length : 0;
    const sendGameMessage = useMemo(
        () =>
            (message, ...args) =>
                dispatch(gameSendMessage(message, ...args)),
        [dispatch]
    );

    useEffect(() => {
        if (!currentGame) {
            return;
        }
        if (showMessages) {
            setLastMessageCount(currentMessageCount);
            setNewMessages(0);
        } else {
            setNewMessages(currentMessageCount - lastMessageCount);
        }
    }, [currentGame, currentMessageCount, lastMessageCount, showMessages]);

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
        'select-cursor': thisPlayer && thisPlayer.selectCard,
        'high-density': highDensity
    });
    const manualMode = currentGame.manualMode;
    const spectating = isSpectating(currentGame, user);
    const showDeckName = (isMe) => canShowDeckName(currentGame, isMe);
    const cardSize = user.settings.cardSize;
    const theirDeck = otherPlayer.deckData;
    const ourDeck = thisPlayer.deckData;
    const showTheirDeckName = showDeckName(false);
    const showOurDeckName = showDeckName(!spectating);
    const theirCardBack = useMemo(
        () => <CardBack size={cardSize} deck={theirDeck} showDeckName={showTheirDeckName} />,
        [cardSize, theirDeck, showTheirDeckName]
    );
    const ourCardBack = useMemo(
        () => <CardBack size={cardSize} deck={ourDeck} showDeckName={showOurDeckName} />,
        [cardSize, ourDeck, showOurDeckName]
    );

    const rootRef = useRef(null);
    const fitRef = useRef(null);
    const halfSize = !!user.settings.optionSettings?.useHalfSizedCards;
    const mode = useBoardLayout({
        containerRef: rootRef,
        fitRef,
        players: [thisPlayer, otherPlayer],
        cardSize,
        halfSize
    });
    const phone = mode !== 'wide';
    const portrait = mode === 'narrow';
    const short = mode === 'short';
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
        dragStore.start(data.card.uuid);
    }, []);

    const finishCarrying = useCallback(() => {
        clearTimeout(dropTimer.current);
        setCarried(null);
        dragStore.finish();
    }, []);

    const putBack = useCallback(() => {
        captureCards();
        finishCarrying();
        setSettles((count) => count + 1);
    }, [finishCarrying]);

    const onDragEnd = useCallback(
        (event) => {
            const data = event.active.data.current;
            const target = event.over?.data.current?.source;
            if (!data) {
                finishCarrying();
                return;
            }

            waitWhereDropped(data.card.uuid, data.source);
            if (!canDrop({ ...data, target })) {
                putBack();
                return;
            }

            setCarried((current) => current && { ...current, dropped: true });
            dropTimer.current = setTimeout(putBack, dropWait);
            sendGameMessage('drop', data.card.uuid, data.source, target);
        },
        [finishCarrying, putBack, sendGameMessage]
    );

    const onDragCancel = useCallback(
        (event) => {
            const data = event.active.data.current;
            if (data) {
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
        };
    }, []);

    useLayoutEffect(() => {
        document.documentElement.dataset.motion = motionEnabled ? 'on' : 'off';
        return () => delete document.documentElement.dataset.motion;
    }, [motionEnabled]);

    const players = currentGame.players;
    useLayoutEffect(() => {
        if (carriedRef.current?.dropped) {
            finishCarrying();
        }
        playPendingFlip();
        playShuffles(players);
    }, [players, finishCarrying]);

    useLayoutEffect(() => {
        if (settles > 0) {
            playPendingFlip();
        }
    }, [settles]);

    const handleDrawPopupChange = (event) => {
        sendGameMessage('showDrawDeck', event.visible);
    };

    const sendChatMessage = (message) => {
        sendGameMessage('chat', message);
    };

    const onShuffleClick = () => {
        sendGameMessage('shuffleDeck');
    };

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

    const onMessagesClick = () => {
        const showState = !showMessages;
        setShowMessages(showState);
        if (showState) {
            setNewMessages(0);
            setLastMessageCount(currentGame.messages.length);
        }
    };

    const onManualModeClick = (event) => {
        event.preventDefault();
        sendGameMessage('toggleManualMode');
    };

    const timeLimitClock = currentGame.useGameTimeLimit ? (
        <TimeLimitClock
            timeLimitStarted={currentGame.gameTimeLimitStarted}
            timeLimitStartedAt={currentGame.gameTimeLimitStartedAt}
            timeLimit={currentGame.gameTimeLimitTime}
            paused={!!currentGame.winner && thisPlayer.promptTitle === 'Game Won'}
        />
    ) : null;

    const sortedHand = useMemo(
        () =>
            [...(thisPlayer.cardPiles.hand || [])].sort((a, b) =>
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
                halfSize={halfSize}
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
        const strip = (
            <div
                data-region='strip'
                className={classNames('board-strip', side)}
                style={{ '--fit': 'var(--pile-fit)' }}
            >
                <IdentityStack
                    player={player}
                    cardBack={cardBack}
                    showDeckName={showDeckName(isMe)}
                    showAccolades={user.settings?.optionSettings?.showAccolades !== false}
                    onMouseOver={cardHoverStore.show}
                    onMouseOut={cardHoverStore.clear}
                />
                {!isMe ? (
                    <HandFan
                        cards={player.cardPiles.hand || []}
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
                <div className='ml-auto flex shrink-0'>
                    <PileCluster
                        player={player}
                        isMe={isMe}
                        pileProps={pilePropsOf(player, isMe, cardBack, side)}
                        onDrawPopupChange={handleDrawPopupChange}
                        onShuffleClick={onShuffleClick}
                        promptedPiles={thisPlayer.promptedPiles}
                    />
                </div>
            </div>
        );
        const play = (
            <div data-region='play' className='board-play' style={{ '--fit': 'var(--card-fit)' }}>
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
        tideRequired: thisPlayer.stats.tideRequired || otherPlayer?.stats?.tideRequired,
        user: player.user
    });

    const topBar = (
        <FitRow className='board-bar top'>
            <PlayerStats {...statsProps(otherPlayer, false)} />
        </FitRow>
    );

    const bottomBar = (
        <FitRow className='board-bar bottom'>
            <PlayerStats
                {...statsProps(thisPlayer, !spectating)}
                matchRecord={getMatchRecord(thisPlayer, otherPlayer)}
                muteSpectators={currentGame.muteSpectators}
                numMessages={newMessages}
                onManualModeClick={onManualModeClick}
                onMessagesClick={onMessagesClick}
                onMuteClick={onMuteClick}
                onSettingsClick={onSettingsClick}
                showControls={!spectating && manualMode}
                showManualMode={!spectating}
                showMessages
            />
        </FitRow>
    );

    const reference = (
        <ReferenceCardPane
            thisPlayer={thisPlayer}
            otherPlayer={otherPlayer}
            currentGame={currentGame}
            user={user}
            i18n={i18n}
            t={t}
            onMouseOver={cardHoverStore.show}
            onMouseOut={cardHoverStore.clear}
            onCardClick={onCardClick}
            onClickTide={onClickTide}
            onClickProphecy={onClickProphecy}
            onMenuItemClick={onMenuItemClick}
            cardSize={cardSize}
            showDeckName={showDeckName}
            spectating={spectating}
        />
    );

    const prompt = (
        <div className='inset-pane'>
            {spectating ? (
                <div />
            ) : (
                <ActivePlayerPrompt
                    cards={cards}
                    buttons={thisPlayer.buttons}
                    controls={thisPlayer.controls}
                    promptText={thisPlayer.menuTitle}
                    promptTitle={thisPlayer.promptTitle}
                    onButtonClick={onCommand}
                    onClickTide={onClickTide}
                    onMouseOver={cardHoverStore.show}
                    onMouseOut={cardHoverStore.clear}
                    user={user}
                    phase={thisPlayer.phase}
                    forcePassAvailable={currentGame.forcePassAvailable && !thisPlayer.activePlayer}
                    onForcePass={() => sendGameMessage('forcePass')}
                />
            )}
            {timeLimitClock}
        </div>
    );

    const chat = (
        <GameChat
            key='gamechat'
            messages={currentGame.messages}
            onCardMouseOut={cardHoverStore.clearOnceMoved}
            onCardMouseOver={cardHoverStore.show}
            onSendChat={sendChatMessage}
            muted={spectating && currentGame.muteSpectators}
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
            <LayoutProvider value={mode}>
                <div
                    ref={rootRef}
                    className={classNames(boardClass, 'board-root')}
                    data-layout={mode}
                    style={boardStyle}
                >
                    {showModal && (
                        <GameConfigurationModal
                            optionSettings={thisPlayer.optionSettings}
                            onOptionSettingToggle={onOptionSettingToggle}
                            onClose={() => setShowModal(false)}
                        />
                    )}
                    {short && (
                        <aside className={`${boardZoom} board-column`}>
                            {reference}
                            {prompt}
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
                            <div className='board-midline' aria-hidden />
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
                            <div className={`${boardZoom} board-dock`}>
                                {reference}
                                {prompt}
                            </div>
                        )}
                    </div>
                    {!phone && (
                        <div className='right-side'>
                            <div
                                className={`${boardZoom} prompt-area relative box-border flex w-64 shrink-0 flex-col items-center justify-end overflow-visible bg-[color:color-mix(in_oklab,var(--surface)_94%,transparent)] px-0.5`}
                            >
                                {reference}
                                {prompt}
                            </div>
                            {showMessages && (
                                <div ref={setChatScrollEl} className={`${boardZoom} chat-scroll`}>
                                    <div className='relative box-border flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'>
                                        {chat}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    <CardZoom />
                    {phone && showMessages && (
                        <div
                            ref={setChatScrollEl}
                            role='dialog'
                            aria-label={t('Chat')}
                            className={`${boardZoom} board-chat-overlay`}
                        >
                            <button
                                type='button'
                                className='board-chat-close'
                                aria-label={t('Close')}
                                onClick={onMessagesClick}
                            >
                                <Icon icon={faXmark} />
                            </button>
                            {chat}
                        </div>
                    )}
                </div>
            </LayoutProvider>
            {carried && <CarriedCard key={carried.uuid} {...carried} />}
            <ConnectionLost />
        </DndContext>
    );
};

GameBoard.displayName = 'GameBoard';

export default GameBoard;
