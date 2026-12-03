import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Button, toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import NewGame from './NewGame';
import GameList from './GameList';
import PendingGame from './PendingGame';
import PasswordGame from './PasswordGame';
import GameFilter from './GameFilter';
import Frame from '../Site/Frame';
import Notice from '../Site/Notice';
import Page from '../Site/Page';
import { lobbyActions } from '../../redux/slices/lobbySlice';
import { lobbySendMessage } from '../../redux/socketActions';
import { useLocation, useNavigate } from 'react-router-dom';

const createMockLobbyGames = () => {
    const mockPlayers = {
        admin: {
            avatar: 'test0',
            deck: { selected: true, status: { basicRules: true } },
            id: 'p-admin',
            name: 'admin',
            role: 'admin'
        },
        test: {
            avatar: 'test1',
            deck: { selected: true, status: { basicRules: true } },
            id: 'p-test',
            name: 'test',
            role: 'supporter'
        },
        contributor: {
            avatar: 'test2',
            deck: { selected: true, status: { basicRules: true } },
            id: 'p-contributor',
            name: 'contributor',
            role: 'contributor'
        }
    };

    const makeGame = (overrides) => ({
        allowSpectators: true,
        createdAt: new Date(Date.now() - 1000 * 60 * 9).toISOString(),
        full: false,
        gameFormat: 'normal',
        gamePrivate: false,
        gameType: 'casual',
        id: `mock-${Math.random().toString(36).slice(2, 10)}`,
        messages: [],
        needsPassword: false,
        owner: 'admin',
        players: { admin: mockPlayers.admin },
        showHand: false,
        spectators: [{ id: 's1', name: 'spectator1' }],
        started: false,
        useGameTimeLimit: false,
        ...overrides
    });

    const demoNodes = ['node1', 'node2', 'node3'];
    let nodeIndex = 0;
    const withDemoNode = (game) => {
        const nextNode = demoNodes[nodeIndex % demoNodes.length];
        nodeIndex += 1;

        return {
            ...game,
            node: nextNode
        };
    };

    return [
        withDemoNode(
            makeGame({
                gameFormat: 'normal',
                gameType: 'beginner',
                name: 'Beginner Open Normal',
                players: { admin: mockPlayers.admin }
            })
        ),
        withDemoNode(
            makeGame({
                gameFormat: 'sealed',
                gameType: 'casual',
                name: 'Casual Sealed + Time',
                useGameTimeLimit: true
            })
        ),
        withDemoNode(
            makeGame({
                gameFormat: 'reversal',
                gameType: 'competitive',
                name: 'Competitive Reversal (password)',
                needsPassword: true
            })
        ),
        withDemoNode(
            makeGame({
                gameFormat: 'adaptive-bo1',
                gameType: 'competitive',
                name: 'Adaptive Bo1 + Show Hand',
                showHand: true
            })
        ),
        withDemoNode(
            makeGame({
                gameFormat: 'alliance',
                gameType: 'casual',
                name: 'Alliance Feature Match',
                players: { admin: mockPlayers.admin, test: mockPlayers.test },
                started: true,
                full: true
            })
        ),
        withDemoNode(
            makeGame({
                gameFormat: 'unchained',
                gameType: 'beginner',
                name: 'Unchained Ladder',
                players: { admin: mockPlayers.admin, contributor: mockPlayers.contributor },
                started: false,
                full: true,
                useGameTimeLimit: true
            })
        ),
        withDemoNode(
            makeGame({
                gameFormat: 'normal',
                gameType: 'casual',
                name: 'Everything On',
                needsPassword: true,
                showHand: true,
                useGameTimeLimit: true
            })
        )
    ];
};

const GameLobby = ({ gameId }) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const location = useLocation();
    const filters = useMemo(
        () => [
            { name: 'beginner', label: t('Beginner') },
            { name: 'casual', label: t('Casual') },
            { name: 'competitive', label: t('Competitive') },
            { name: 'normal', label: t('Normal') },
            { name: 'sealed', label: t('Sealed') },
            { name: 'reversal', label: t('Reversal') },
            { name: 'adaptive-bo1', label: t('Adaptive (Bo1)') },
            { name: 'alliance', label: t('Alliance') },
            { name: 'unchained', label: t('Unchained') }
        ],
        [t]
    );
    const filterDefaults = useMemo(() => {
        const defaults = {};
        for (const filter of filters) {
            defaults[filter.name] = true;
        }
        return defaults;
    }, [filters]);

    const { games, newGame, newGameInstance, currentGame, passwordGame, gameError } = useSelector(
        (state) => ({
            games: state.lobby.games,
            newGame: state.lobby.newGame,
            newGameInstance: state.lobby.newGameInstance,
            currentGame: state.lobby.currentGame,
            passwordGame: state.lobby.passwordGame,
            gameError: state.lobby.gameError
        })
    );
    const user = useSelector((state) => state.account.user);
    const [currentFilter, setCurrentFilter] = useState(filterDefaults);
    const [quickJoin, setQuickJoin] = useState(false);
    const topRef = useRef(null);
    const useMockGames = useMemo(() => {
        const search = new URLSearchParams(location.search);
        return search.get('mock') === '1';
    }, [location.search]);
    const mockGames = useMemo(() => createMockLobbyGames(), []);
    const visibleGames = useMemo(
        () => (useMockGames ? mockGames : games),
        [games, mockGames, useMockGames]
    );

    useEffect(() => {
        if ('Notification' in window && Notification.permission !== 'granted') {
            Notification.requestPermission(() => {});
        }

        const filter = localStorage.getItem('gameFilter');
        if (filter) {
            setCurrentFilter({ ...filterDefaults, ...JSON.parse(filter) });
        }
    }, [filterDefaults]);

    const openNewGame = (isQuickJoin) => {
        setQuickJoin(isQuickJoin);
        dispatch(lobbyActions.startNewGame());
    };

    useEffect(() => {
        if (!currentGame && gameId && visibleGames.length > 0) {
            const game = visibleGames.find((x) => x.id === gameId);
            const isAdmin = !!user?.permissions?.canManageGames;
            const requiresPassword = game?.needsPassword && !isAdmin;

            if (!game) {
                toast.danger(t('The game you tried to join was not found.'));
            } else if (!game.started && Object.keys(game.players).length < 2) {
                if (requiresPassword) {
                    dispatch(lobbyActions.joinPasswordGame({ game, joinType: 'Join' }));
                } else {
                    dispatch(lobbySendMessage('joingame', gameId));
                }
            } else if (requiresPassword) {
                dispatch(lobbyActions.joinPasswordGame({ game, joinType: 'Watch' }));
            } else {
                dispatch(lobbySendMessage('watchgame', game.id));
            }

            navigate('/play', { replace: true });
        }
    }, [currentGame, dispatch, gameId, navigate, t, user, visibleGames]);

    useEffect(() => {
        if (!gameError) {
            return;
        }

        const gameRemovedError = 'The game has timed out and is no longer available.';
        const shouldToast = gameError === gameRemovedError;

        if (!shouldToast) {
            return;
        }

        toast.danger(t(gameError));
        dispatch(lobbyActions.clearGameError());
    }, [currentGame, dispatch, gameError, t]);

    const typeFilters = filters.slice(0, 3);
    const formatFilters = filters.slice(3);
    const pendingGameId = currentGame?.started === false ? currentGame.id : undefined;

    useEffect(() => {
        if (pendingGameId) {
            topRef.current?.scrollIntoView({ block: 'start' });
        }
    }, [pendingGameId]);

    const isBusy = !!currentGame || newGame;

    return (
        <Page size='wide' ref={topRef}>
            {newGame && <NewGame key={`new-game-${newGameInstance}`} quickJoin={quickJoin} />}
            {currentGame?.started === false && <PendingGame />}
            {passwordGame && <PasswordGame />}

            <Frame
                title={t('Play')}
                actions={
                    <>
                        <Button
                            variant='tertiary'
                            isDisabled={!user || isBusy}
                            onPress={() => openNewGame(true)}
                        >
                            {t('Quick Join')}
                        </Button>
                        <Button
                            variant='primary'
                            isDisabled={!user || isBusy}
                            onPress={() => openNewGame(false)}
                        >
                            {t('New Game')}
                        </Button>
                    </>
                }
                bodyClassName='gap-5'
            >
                {gameError && !currentGame && <Notice kind='error'>{t(gameError)}</Notice>}
                {!user && (
                    <Notice kind='warning'>
                        {t('Please log in to be able to start a new game')}
                    </Notice>
                )}
                <GameFilter
                    groups={[
                        typeFilters,
                        formatFilters,
                        [{ name: 'onlyShowNew', label: t('Only show new games'), isOptIn: true }]
                    ]}
                    filter={currentFilter}
                    onFilterChanged={(filter) => {
                        setCurrentFilter(filter);
                        localStorage.setItem('gameFilter', JSON.stringify(filter));
                    }}
                />
                {visibleGames.length === 0 ? (
                    <p className='py-6 text-center text-sm text-ink-dim'>
                        {t(
                            'No games are currently in progress. Click the buttons above to start one.'
                        )}
                    </p>
                ) : (
                    <GameList
                        games={visibleGames}
                        gameFilter={currentFilter}
                        onJoinOrWatchClick={() => topRef.current?.scrollIntoView(false)}
                    />
                )}
            </Frame>
        </Page>
    );
};

export default GameLobby;
