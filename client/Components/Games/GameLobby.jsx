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

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000).toISOString();

const mockPlayer = (name, houses = [], extra = {}) => ({
    deck: { selected: true, status: { basicRules: true } },
    houses,
    id: `p-${name}`,
    name,
    role: 'user',
    ...extra
});

const mockPlayers = (...list) => Object.fromEntries(list.map((player) => [player.name, player]));

const mockGame = (overrides) => ({
    allowSpectators: true,
    createdAt: minutesAgo(5),
    full: false,
    gameFormat: 'normal',
    gamePrivate: false,
    gameType: 'casual',
    messages: [],
    needsPassword: false,
    node: 'node1',
    showHand: false,
    spectators: [],
    started: false,
    useGameTimeLimit: false,
    ...overrides
});

const createMockLobbyGames = () => [
    mockGame({
        id: 'mock-1',
        name: 'Quick casual game',
        createdAt: minutesAgo(2),
        owner: 'Quixo',
        players: mockPlayers(mockPlayer('Quixo'))
    }),
    mockGame({
        id: 'mock-bot',
        name: 'Practice against a bot',
        createdAt: minutesAgo(1),
        owner: 'ArchonBot',
        players: mockPlayers(mockPlayer('ArchonBot', [], { role: 'bot' }))
    }),
    mockGame({
        id: 'mock-2',
        name: 'Vault Tour practice, bring your best',
        gameType: 'competitive',
        createdAt: minutesAgo(6),
        needsPassword: true,
        useGameTimeLimit: true,
        owner: 'Ortannu',
        players: mockPlayers(mockPlayer('Ortannu', [], { role: 'supporter' }))
    }),
    mockGame({
        id: 'mock-3',
        name: 'New player, please be patient',
        gameType: 'beginner',
        createdAt: minutesAgo(11),
        owner: 'Archimedes',
        players: mockPlayers(mockPlayer('Archimedes'))
    }),
    mockGame({
        id: 'mock-4',
        name: 'Sealed night',
        gameFormat: 'sealed',
        createdAt: minutesAgo(3),
        owner: 'Dodger',
        players: mockPlayers(mockPlayer('Dodger'))
    }),
    mockGame({
        id: 'mock-5',
        name: 'Waiting for deck selection',
        gameFormat: 'alliance',
        createdAt: minutesAgo(1),
        full: true,
        owner: 'Lieutenant_Khrkhar',
        players: mockPlayers(
            mockPlayer('Lieutenant_Khrkhar'),
            mockPlayer('Krump', [], { deck: {} })
        )
    }),
    mockGame({
        id: 'mock-6',
        name: 'Round 3, table 1',
        gameType: 'competitive',
        started: true,
        full: true,
        createdAt: minutesAgo(38),
        useGameTimeLimit: true,
        spectators: [
            { id: 's1', name: 'watcher1' },
            { id: 's2', name: 'watcher2' }
        ],
        owner: 'Brammo',
        players: mockPlayers(
            mockPlayer('Brammo', ['brobnar', 'dis', 'logos'], { role: 'contributor' }),
            mockPlayer('Tantadlin', ['mars', 'sanctum', 'shadows'])
        )
    }),
    mockGame({
        id: 'mock-7',
        name: 'Casual normal',
        started: true,
        full: true,
        createdAt: minutesAgo(22),
        showHand: true,
        spectators: [{ id: 's3', name: 'watcher3' }],
        owner: 'Quixo',
        players: mockPlayers(
            mockPlayer('Quixo', ['untamed', 'star alliance', 'saurian']),
            mockPlayer('Ganger_Chieftain', ['brobnar', 'ekwidon', 'geistoid'])
        )
    }),
    mockGame({
        id: 'mock-8',
        name: 'Reversal with friends',
        gameFormat: 'reversal',
        started: true,
        full: true,
        createdAt: minutesAgo(71),
        node: 'node2',
        owner: 'Dextre',
        players: mockPlayers(
            mockPlayer('Dextre', ['logos', 'shadows', 'untamed']),
            mockPlayer('Bad_Penny', ['shadows', 'dis', 'mars'], { role: 'supporter' })
        )
    }),
    mockGame({
        id: 'mock-9',
        name: 'Testing a new deck',
        gameFormat: 'unchained',
        started: true,
        full: true,
        allowSpectators: false,
        createdAt: minutesAgo(104),
        node: 'node2',
        owner: 'Sequis',
        players: mockPlayers(
            mockPlayer('Sequis', ['sanctum', 'dis', 'brobnar']),
            mockPlayer('Mother', ['logos', 'mars', 'star alliance'])
        )
    }),
    mockGame({
        id: 'mock-10',
        name: 'Adaptive, game 1',
        gameFormat: 'adaptive-bo1',
        gameType: 'competitive',
        started: true,
        full: true,
        createdAt: minutesAgo(15),
        node: 'node3',
        spectators: [
            { id: 's4', name: 'watcher4' },
            { id: 's5', name: 'watcher5' },
            { id: 's6', name: 'watcher6' }
        ],
        owner: 'Duskwitch',
        players: mockPlayers(
            mockPlayer('Duskwitch', ['untamed', 'dis', 'shadows']),
            mockPlayer('Commander_Remiel', ['sanctum', 'saurian', 'star alliance'])
        )
    }),
    mockGame({
        id: 'mock-11',
        name: 'Beginner practice',
        gameType: 'beginner',
        started: true,
        full: true,
        createdAt: minutesAgo(9),
        node: 'node3',
        owner: 'Archimedes',
        players: mockPlayers(
            mockPlayer('Archimedes', ['logos', 'mars', 'untamed']),
            mockPlayer('Troll', ['brobnar', 'sanctum', 'shadows'])
        )
    })
];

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
        return import.meta.env.DEV && search.get('mock') === '1';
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
                        [
                            { name: 'botGames', label: t('Games with bots') },
                            { name: 'onlyShowNew', label: t('Only show new games'), isOptIn: true }
                        ]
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
