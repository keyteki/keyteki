import React, { useRef, useState, useEffect, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, toast } from '@heroui/react';
import { faCopy } from '@fortawesome/free-solid-svg-icons';
import { faFlag } from '@fortawesome/free-regular-svg-icons';

import Frame from '../Site/Frame';
import Group from '../Site/Group';
import Notice from '../Site/Notice';
import ChatArea from '../Site/ChatArea';
import GameActionButton from '../Site/GameActionButton';
import PendingButton from '../Site/PendingButton';
import Icon from '../Icon';
import Messages from '../GameBoard/Messages';
import SelectDeckModal from './SelectDeckModal';
import {
    lobbyLeaveGameRequested,
    lobbySendMessage,
    lobbyStartGameRequested
} from '../../redux/socketActions';
import PendingGamePlayers from './PendingGamePlayers';
import ReportDialog from '../Reports/ReportDialog';
import { useBlockedNames } from '../Reports/useBlockedNames';
import { isFromBlockedUser } from '../GameBoard/chatMessages';
import { isBot } from '../Site/BotTag';
import { gameTypeDescriptions } from './GameTypes';
import { gameFormatLabels, gameTypeLabels } from './GameList';
import { Constants } from '../../constants';

import ChargeMp3 from '../../assets/sound/charge.mp3';
import ChargeOgg from '../../assets/sound/charge.ogg';

function showNotification(notification) {
    if (!window.Notification || Notification.permission !== 'granted') {
        return;
    }

    try {
        const windowNotification = new Notification('The Crucible Online', notification);

        setTimeout(() => windowNotification.close(), 5000);
    } catch {
        // Some browsers (e.g. Chrome on Linux/Android, or any context with an active service
        // worker) disallow the direct `Notification` constructor and throw "Illegal constructor".
        // Fall back to ServiceWorkerRegistration.showNotification when available.
        if (navigator.serviceWorker?.ready) {
            navigator.serviceWorker.ready
                .then((reg) => reg.showNotification('The Crucible Online', notification))
                .catch(() => {});
        }
    }
}

const PendingGame = () => {
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const user = useSelector((state) => state.account.user);
    const connected = useSelector((state) => state.lobby.connected);
    const connecting = useSelector((state) => state.games.connecting);
    const gameError = useSelector((state) => state.lobby.gameError);
    const gameHost = useSelector((state) => state.games.gameHost);
    const notification = useRef();
    const [waiting, setWaiting] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [playerCount, setPlayerCount] = useState(0);
    const [reportTarget, setReportTarget] = useState();
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const blockedNames = useBlockedNames();
    const messages = useMemo(
        () =>
            (currentGame?.messages || []).filter(
                (message) => !isFromBlockedUser(message, blockedNames)
            ),
        [blockedNames, currentGame?.messages]
    );

    useEffect(() => {
        if (!user) {
            return;
        }

        const players = Object.values(currentGame.players).length;

        if (
            notification.current &&
            playerCount === 1 &&
            players === 2 &&
            currentGame.owner === user.username
        ) {
            const promise = notification.current?.play();

            if (promise !== undefined) {
                promise.catch(() => {}).then(() => {});
            }

            const otherPlayer = Object.values(currentGame.players).find(
                (p) => p.name !== user.username
            );

            showNotification({
                body: `${otherPlayer.name} has joined your game`,
                icon: `/img/avatar/${otherPlayer.username}.png`
            });
        }

        setPlayerCount(players);

        if (connecting) {
            setWaiting(false);
        }
    }, [currentGame, user, playerCount, connecting]);

    useEffect(() => {
        if (gameError) {
            setWaiting(false);
        }
    }, [gameError]);

    useEffect(() => {
        if (currentGame && currentGame.gameFormat === 'sealed') {
            dispatch(lobbySendMessage('getsealeddeck', currentGame.id));
        }
        // eslint-disable-next-line @eslint-react/exhaustive-deps
    }, []);

    if (!currentGame) {
        return null;
    }

    const deckFilter = {};
    let expansions = [];

    if (currentGame.gameFormat !== 'alliance') {
        deckFilter.isAlliance = false;
    }

    if (currentGame.gameFormat === 'unchained') {
        expansions = Constants.Expansions.filter((e) => e.value === '601');
    } else {
        expansions = Constants.Expansions.filter((e) => e.value !== '601');
    }

    deckFilter.expansion = expansions;

    const players = Object.values(currentGame.players || {});
    const isOwner = currentGame.owner === user?.username;
    const isPlaying = players.some((player) => player.name === user?.username);
    const botOpponent =
        isPlaying && players.find((player) => player.name !== user?.username && isBot(player));
    const decksChosen = players.every((player) => !!player.deck?.selected);
    const isReady = players.length === 2 && decksChosen;
    const canStart = !!user && isOwner && !connecting && decksChosen && !waiting;
    const gameLink = `${window.location.protocol}//${window.location.host}/play?gameId=${currentGame.id}`;

    const getGameStatus = () => {
        if (gameError) {
            return t(gameError);
        }

        if (connecting) {
            return t('Connecting to game server {{host}}', { host: gameHost });
        }

        if (waiting) {
            return t('Waiting for lobby server...');
        }

        if (players.length < 2) {
            return t('Waiting for players to join');
        }

        if (!isReady) {
            return t('Waiting for everyone to choose a deck');
        }

        return isOwner
            ? t('Everyone is ready. Start the game when you are.')
            : t('Everyone is ready. Waiting for the host to start the game.');
    };

    const handleCopyGameLink = async () => {
        try {
            await navigator.clipboard.writeText(gameLink);
            toast.success(t('Game link copied'));
        } catch {
            toast.danger(t('Unable to copy game link'));
        }
    };

    const details = [
        [t('Type'), t(gameTypeLabels[currentGame.gameType] ?? currentGame.gameType)],
        [t('Format'), t(gameFormatLabels[currentGame.gameFormat] ?? currentGame.gameFormat)]
    ];

    return (
        <Frame
            title={currentGame.name}
            description={
                gameTypeDescriptions[currentGame.gameType] &&
                t(gameTypeDescriptions[currentGame.gameType])
            }
            actions={
                <>
                    <PendingButton
                        variant='tertiary'
                        isDisabled={!connected || isLeaving}
                        isPending={isLeaving}
                        onPress={() => {
                            setIsLeaving(true);
                            dispatch(lobbyLeaveGameRequested(currentGame.id));
                        }}
                    >
                        {t('Leave')}
                    </PendingButton>
                    {isOwner && (
                        <GameActionButton
                            isDisabled={!connected || !canStart}
                            isPending={waiting && !gameError}
                            onPress={() => {
                                setWaiting(true);
                                dispatch(lobbyStartGameRequested(currentGame.id));
                            }}
                        >
                            {t('Start game')}
                        </GameActionButton>
                    )}
                </>
            }
            bodyClassName='gap-6'
        >
            <audio ref={notification}>
                <source src={ChargeMp3} type='audio/mpeg' />
                <source src={ChargeOgg} type='audio/ogg' />
            </audio>
            <dl className='flex flex-wrap gap-x-6 gap-y-1 text-sm'>
                {details.map(([term, value]) => (
                    <div key={term} className='flex gap-1.5'>
                        <dt className='text-ink-faint'>{term}</dt>
                        <dd className='text-ink'>{value}</dd>
                    </div>
                ))}
            </dl>
            {botOpponent && (
                <Notice kind='warning'>
                    {t(
                        '{{player}} is an AI bot, not a person. If you want to play someone else, leave this game.',
                        { player: botOpponent.name }
                    )}
                </Notice>
            )}
            <Notice kind={gameError ? 'error' : isReady && !waiting ? 'success' : 'info'}>
                {getGameStatus()}
            </Notice>
            <div className='grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-2'>
                <div className='flex min-w-0 flex-col gap-6'>
                    <Group title={t('Players')}>
                        <PendingGamePlayers
                            currentGame={currentGame}
                            user={user}
                            onSelectDeck={() => setShowModal(true)}
                            onReportPlayer={(username) =>
                                setReportTarget({ source: 'user', username })
                            }
                        />
                        {currentGame.spectators.length > 0 && (
                            <p className='mt-3 text-sm text-ink-faint'>
                                {t('Watching:')}{' '}
                                {currentGame.spectators.map((spectator, index) => (
                                    <span
                                        key={spectator.name}
                                        className='inline-flex items-center text-ink-dim'
                                    >
                                        {spectator.name}
                                        {user && spectator.name !== user.username && (
                                            <Button
                                                isIconOnly
                                                size='sm'
                                                variant='ghost'
                                                aria-label={t('Report {{name}}', {
                                                    name: spectator.name
                                                })}
                                                className='h-6 w-6 min-w-6 text-ink-faint'
                                                onPress={() =>
                                                    setReportTarget({
                                                        source: 'user',
                                                        username: spectator.name
                                                    })
                                                }
                                            >
                                                <Icon icon={faFlag} />
                                            </Button>
                                        )}
                                        {index < currentGame.spectators.length - 1 && ','}
                                    </span>
                                ))}
                            </p>
                        )}
                    </Group>
                    <Group
                        title={t('Invite')}
                        description={t('Send this link to someone so they can join.')}
                    >
                        <div className='flex min-w-0 items-center gap-1 border border-gold-hair bg-well py-1 pl-3 pr-1'>
                            <a
                                href={gameLink}
                                target='_blank'
                                rel='noopener noreferrer'
                                className='min-w-0 flex-1 truncate text-sm text-ink-dim hover:text-ink'
                            >
                                {gameLink}
                            </a>
                            <Button size='sm' variant='ghost' onPress={handleCopyGameLink}>
                                <Icon icon={faCopy} />
                                {t('Copy')}
                            </Button>
                        </div>
                    </Group>
                </div>
                <Group title={t('Chat')}>
                    <ChatArea
                        classNames={{
                            wrapper: 'h-72 overflow-hidden border border-gold-hair bg-well',
                            messages: 'flex flex-col gap-1.5 p-3 text-sm'
                        }}
                        messageCount={messages.length}
                        onSendMessage={(message) => dispatch(lobbySendMessage('chat', message))}
                        placeholder={t('Send a message')}
                        maxInputLength={512}
                    >
                        <Messages
                            messages={messages}
                            onReport={(message) =>
                                setReportTarget({ ...message, source: 'pendinggame' })
                            }
                        />
                    </ChatArea>
                </Group>
            </div>
            {reportTarget && (
                <ReportDialog target={reportTarget} onClose={() => setReportTarget(undefined)} />
            )}
            {showModal && (
                <SelectDeckModal
                    expansions={expansions}
                    deckFilter={deckFilter}
                    onClose={() => setShowModal(false)}
                    onDeckSelected={(deck) => {
                        setShowModal(false);
                        dispatch(
                            lobbySendMessage(
                                'selectdeck',
                                currentGame.id,
                                deck.id,
                                deck.isStandalone
                            )
                        );
                    }}
                />
            )}
        </Frame>
    );
};

PendingGame.displayName = 'PendingGame';

export default PendingGame;
