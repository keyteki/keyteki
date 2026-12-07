import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { configureStore } from '@reduxjs/toolkit';
import { Provider, useDispatch, useSelector } from 'react-redux';

import rootReducer from '../redux/reducers';
import { api } from '../redux/api';
import { gameSendMessage } from '../redux/socketActions';
import { lobbyActions } from '../redux/slices/lobbySlice';
import { gamesActions } from '../redux/slices/gamesSlice';
import GameBoard from '../Components/GameBoard/GameBoard';
import { useDragMove } from '../Components/GameBoard/useDragMove';
import { createGameChannel } from '../redux/middleware/gameChannel';
import { boardBackgroundUrl } from '../backgrounds';
import boardFixtures from './boardFixtures.json';
import {
    allCards,
    applyMessage,
    asSpectator,
    mockActions,
    opponentName,
    spectatorName,
    viewer,
    withLongText,
    withUses
} from './mockActions';

const fixtureNames = Object.keys(boardFixtures);
const lags = [
    ['0', 'None'],
    ['300', '0.3s'],
    ['1000', '1s'],
    ['5000', '5s']
];
const toggles = [
    ['manual', 'Manual'],
    ['spectate', 'Spectate'],
    ['long', 'Long text'],
    ['alone', 'No opponent'],
    ['limit', 'Time limit']
];

const queryValue = (name) => new URLSearchParams(window.location.search).get(name);
const readOptions = () => ({
    fixture: fixtureNames.includes(queryValue('fixture')) ? queryValue('fixture') : 'mid',
    lag: lags.some(([value]) => value === queryValue('lag')) ? queryValue('lag') : '0',
    ...Object.fromEntries(toggles.map(([name]) => [name, queryValue(name) === '1']))
});
const setQuery = (options) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(options)) {
        if (!value || value === '0') {
            url.searchParams.delete(key);
        } else {
            url.searchParams.set(key, value === true ? '1' : value);
        }
    }
    window.history.replaceState(window.history.state, '', url);
};

const server = {
    truth: null,
    options: readOptions(),
    lost: false,
    handled: 0,
    timers: new Set(),
    channel: null
};
const withMenus = (game) => {
    const menus = boardFixtures[server.options.fixture].menus ?? {};
    const shown = structuredClone(game);
    for (const player of Object.values(shown.players)) {
        for (const card of player.cardPiles.cardsInPlay ?? []) {
            for (const one of [card, ...(card.upgrades ?? [])]) {
                one.menu = menus[one.uuid];
            }
        }
    }
    return shown;
};
const withoutOpponent = (game) => ({
    ...game,
    players: Object.fromEntries(Object.entries(game.players).filter(([name]) => name === viewer))
});
const limitStartedAt = new Date(Date.now() - 36 * 60000);
const withTimeLimit = (game) => ({
    ...game,
    useGameTimeLimit: true,
    gameTimeLimitTime: 40,
    gameTimeLimitStarted: true,
    gameTimeLimitStartedAt: limitStartedAt
});
const shownState = () => {
    const { long, spectate, alone, limit } = server.options;
    let game = server.truth.manualMode
        ? withMenus(server.truth)
        : withUses(structuredClone(server.truth), viewer);
    game = limit ? withTimeLimit(game) : game;
    game = long ? withLongText(game) : game;
    game = alone ? withoutOpponent(game) : game;
    return spectate ? asSpectator(game) : game;
};
const viewerName = () => (server.options.spectate ? spectatorName : viewer);
const sendState = () =>
    server.channel.receive({ ...shownState(), handledMessages: server.handled });
const later = (apply) => {
    const lag = Number(server.options.lag);
    if (lag === 0) {
        apply();
        return;
    }
    const timer = setTimeout(() => {
        server.timers.delete(timer);
        apply();
    }, lag);
    server.timers.add(timer);
};

const receiveMessage = (message, ...args) => {
    // eslint-disable-next-line no-console
    console.info('[dev board]', message, ...args);
    if (server.lost) {
        return;
    }
    later(() => {
        server.handled++;
        const game = structuredClone(server.truth);
        if (!server.options.spectate && applyMessage(game, viewer, message, args)) {
            server.truth = game;
        }
        sendState();
    });
};

const mockServer = (store) => (next) => (action) => {
    if (gamesActions.reconnectNow.match(action) && server.lost) {
        clearTimeout(retry);
        store.dispatch(gamesActions.socketReconnecting());
        retry = setTimeout(() => regainConnection(store.dispatch), 1200);
    }
    if (gameSendMessage.match(action)) {
        const { message, args } = action.payload;
        server.channel.send(message, args);
    }
    return next(action);
};

const loadFixture = (store) => {
    server.timers.forEach(clearTimeout);
    server.timers.clear();
    server.handled = 0;
    server.channel = createGameChannel({ store, emit: receiveMessage });
    const fixture = boardFixtures[server.options.fixture];
    server.truth = { ...structuredClone(fixture.game), manualMode: server.options.manual };
    store.dispatch(lobbyActions.clearGameState());
    sendState();
};

const createBoardStore = (settings) =>
    configureStore({
        reducer: rootReducer,
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(
                api.middleware,
                mockServer
            ),
        preloadedState: {
            account: { user: { username: viewerName(), permissions: {}, settings } },
            cards: { decks: [], cards: allCards },
            games: { connected: true }
        }
    });

let retry;
const loseConnection = (dispatch) => {
    clearTimeout(retry);
    server.lost = true;
    dispatch(gamesActions.socketDisconnected('transport close'));
    let delay = 1000;
    const schedule = () => {
        dispatch(gamesActions.socketRetryScheduled(Date.now() + delay));
        retry = setTimeout(attempt, delay);
        delay = Math.min(delay * 2, 10000);
    };
    const attempt = () => {
        dispatch(gamesActions.socketReconnecting());
        retry = setTimeout(() => {
            dispatch(gamesActions.socketConnectError('xhr poll error'));
            schedule();
        }, 1000);
    };
    schedule();
};
const regainConnection = (dispatch) => {
    clearTimeout(retry);
    server.lost = false;
    server.handled = 0;
    server.channel.reset();
    dispatch(gamesActions.socketReconnected());
    sendState();
};

const panelButton =
    'rounded-sm border border-gold-hair px-2 py-0.5 text-left text-xs text-ink hover:bg-quiet aria-pressed:bg-action aria-pressed:text-action-fg';

const ControlsPanel = ({ children }) => {
    const [open, setOpen] = useState(() => localStorage.getItem('dev-board-open') !== 'false');
    const { panelRef, handleRef, keepInView } = useDragMove({
        storageKey: 'dev-board-position',
        getDefaultPosition: (panel) => ({ x: 4, y: window.innerHeight - panel.offsetHeight - 4 })
    });

    useEffect(() => {
        const observer = new ResizeObserver(keepInView);
        observer.observe(panelRef.current);
        return () => observer.disconnect();
    }, [panelRef, keepInView]);

    const toggle = () => {
        setOpen(!open);
        localStorage.setItem('dev-board-open', String(!open));
    };

    return createPortal(
        <div
            ref={panelRef}
            data-dev-panel=''
            className='fixed left-0 top-0 z-2000 flex max-h-dvh w-60 flex-col overflow-hidden rounded-md border border-gold-line bg-panel/95 text-xs text-ink shadow-lg'
        >
            <div
                ref={handleRef}
                className='flex shrink-0 cursor-grab touch-none select-none items-center border-b border-gold-hair p-2 font-semibold'
            >
                <span className='flex-1'>Dev board</span>
                <button
                    type='button'
                    data-no-drag=''
                    className='rounded-sm px-1.5 text-ink-faint hover:bg-quiet'
                    aria-label={open ? 'Hide the controls' : 'Show the controls'}
                    aria-expanded={open}
                    onClick={toggle}
                >
                    {open ? '▾' : '▸'}
                </button>
            </div>
            {open && (
                <div className='flex min-h-0 flex-col gap-2.5 overflow-y-auto p-2'>{children}</div>
            )}
        </div>,
        document.body
    );
};

const Section = ({ title, children }) => (
    <div className='flex flex-col gap-1'>
        <div className='text-[0.625rem] font-semibold uppercase tracking-wider text-ink-faint'>
            {title}
        </div>
        {children}
    </div>
);

const Segmented = ({ label, value, options, onChange }) => (
    <div role='radiogroup' aria-label={label} className='flex gap-0.5'>
        {options.map(([option, text]) => (
            <button
                key={option}
                type='button'
                role='radio'
                aria-checked={value === option}
                aria-pressed={value === option}
                className={classNames(panelButton, 'flex-1 text-center')}
                onClick={() => onChange(option)}
            >
                {text}
            </button>
        ))}
    </div>
);

const Toggle = ({ label, checked, onChange }) => (
    <label className='flex cursor-pointer items-center gap-1.5'>
        <input
            type='checkbox'
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
        />
        {label}
    </label>
);

const ConnectionToggle = () => {
    const dispatch = useDispatch();
    const lost = useSelector((state) => !!state.games.lost);
    return (
        <Toggle
            label='Lose connection'
            checked={lost}
            onChange={(lose) => (lose ? loseConnection : regainConnection)(dispatch)}
        />
    );
};

// Development only: the real game board against a mock server. Choices are kept in the address:
// ?fixture=crowded&manual=1&spectate=1&long=1&alone=1&limit=1&lag=300|1000|5000, and &panel=0 hides the controls.
const DevBoard = () => {
    const siteUser = useSelector((state) => state.account.user);
    const [options, setOptions] = useState(() => server.options);
    const [actor, setActor] = useState('you');
    const [panel] = useState(() => queryValue('panel') !== '0');
    const settings = useMemo(
        () => ({
            cardSize: 'normal',
            background: 'Brobnar',
            optionSettings: {},
            ...siteUser?.settings
        }),
        [siteUser?.settings]
    );
    const freshStore = () => {
        clearTimeout(retry);
        server.lost = false;
        const created = createBoardStore(settings);
        loadFixture(created);
        return created;
    };
    const [store, setStore] = useState(freshStore);

    const change = (changes) => {
        const next = { ...options, ...changes };
        if ('lag' in changes || 'long' in changes) {
            server.options = next;
            setOptions(next);
            setQuery(next);
            if ('long' in changes) {
                sendState();
            }
            return;
        }
        server.options = next;
        setOptions(next);
        setQuery(next);
        setStore(freshStore());
    };
    const act = (action) => {
        if (server.lost) {
            return;
        }
        later(() => {
            const game = structuredClone(server.truth);
            action.apply(game, actor === 'you' ? viewer : opponentName(game));
            server.truth = game;
            sendState();
        });
    };

    return (
        <div
            className='h-full bg-cover bg-center'
            style={{ backgroundImage: `url('${boardBackgroundUrl(settings)}')` }}
        >
            <Provider store={store}>
                <div className='h-full'>
                    <GameBoard />
                </div>
                {panel && (
                    <ControlsPanel>
                        <Section title='Scenario'>
                            <div className='flex gap-1'>
                                <select
                                    className='w-full min-w-0 rounded-sm border border-gold-hair bg-panel px-1 py-0.5'
                                    aria-label='Scenario'
                                    value={options.fixture}
                                    onChange={(event) => change({ fixture: event.target.value })}
                                >
                                    {fixtureNames.map((name) => (
                                        <option key={name} value={name}>
                                            {name}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type='button'
                                    className={panelButton}
                                    aria-label='Reset'
                                    title='Reset'
                                    onClick={() => change({})}
                                >
                                    ↻
                                </button>
                            </div>
                            <div className='flex flex-wrap gap-x-3 gap-y-1'>
                                {toggles.map(([name, label]) => (
                                    <Toggle
                                        key={name}
                                        label={label}
                                        checked={options[name]}
                                        onChange={(checked) => change({ [name]: checked })}
                                    />
                                ))}
                            </div>
                        </Section>
                        <Section title='Acting as'>
                            <Segmented
                                label='Acting as'
                                value={actor}
                                options={[
                                    ['you', 'You'],
                                    ['opponent', 'Opponent']
                                ]}
                                onChange={setActor}
                            />
                        </Section>
                        {Object.entries(mockActions).map(([title, actions]) => (
                            <Section key={title} title={title}>
                                <div className='grid grid-cols-2 gap-1'>
                                    {Object.entries(actions).map(([name, action]) => (
                                        <button
                                            key={name}
                                            type='button'
                                            className={panelButton}
                                            data-action={name}
                                            onClick={() => act(action)}
                                        >
                                            {action.label}
                                        </button>
                                    ))}
                                </div>
                            </Section>
                        ))}
                        <Section title='Lag and connection'>
                            <Segmented
                                label='Lag'
                                value={options.lag}
                                options={lags}
                                onChange={(lag) => change({ lag })}
                            />
                            <ConnectionToggle />
                        </Section>
                    </ControlsPanel>
                )}
            </Provider>
        </div>
    );
};

export default DevBoard;
