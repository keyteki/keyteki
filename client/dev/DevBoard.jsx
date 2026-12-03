import React, { useMemo, useState } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';

import rootReducer from '../redux/reducers';
import { api } from '../redux/api';
import { gameSendMessage } from '../redux/socketActions';
import GameBoard from '../Components/GameBoard/GameBoard';
import { boardBackgroundUrl } from '../backgrounds';
import boardFixtures from './boardFixtures.json';

const viewer = 'test0';
const fixtureNames = Object.keys(boardFixtures);

const logMessages = () => (next) => (action) => {
    if (gameSendMessage.match(action)) {
        // eslint-disable-next-line no-console
        console.info('[dev board]', action.payload.message, ...action.payload.args);
    }
    return next(action);
};

const createBoardStore = (fixture, settings, manualMode) =>
    configureStore({
        reducer: rootReducer,
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(
                api.middleware,
                logMessages
            ),
        preloadedState: {
            account: { user: { username: viewer, permissions: {}, settings } },
            cards: { decks: [], cards: fixture.cards },
            lobby: {
                ...rootReducer(undefined, { type: '@@init' }).lobby,
                currentGame: { ...fixture.game, manualMode }
            }
        }
    });

const panelButton =
    'rounded-sm border border-gold-hair px-2 py-0.5 text-xs text-ink hover:bg-quiet aria-pressed:bg-action aria-pressed:text-action-fg';

const DevBoard = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const siteUser = useSelector((state) => state.account.user);
    const [resets, setResets] = useState(0);
    const [manualMode, setManualMode] = useState(false);
    const name = fixtureNames.includes(searchParams.get('fixture'))
        ? searchParams.get('fixture')
        : 'mid';

    const settings = useMemo(
        () => ({
            cardSize: 'normal',
            background: 'Brobnar',
            optionSettings: {},
            ...siteUser?.settings
        }),
        [siteUser?.settings]
    );
    const store = useMemo(
        () => createBoardStore(boardFixtures[name], settings, manualMode),
        // resets rebuilds the store from the fixture
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [name, settings, manualMode, resets]
    );

    return (
        <div
            className='h-full bg-cover bg-center'
            style={{ backgroundImage: `url('${boardBackgroundUrl(settings)}')` }}
        >
            <Provider store={store}>
                <GameBoard />
            </Provider>
            <div
                data-dev-panel=''
                className='fixed bottom-2 left-2 z-2000 flex flex-wrap items-center gap-1 rounded-md border border-gold-line bg-panel/95 p-1.5 shadow-lg'
            >
                {fixtureNames.map((fixture) => (
                    <button
                        key={fixture}
                        type='button'
                        aria-pressed={fixture === name}
                        className={panelButton}
                        onClick={() => setSearchParams({ fixture })}
                    >
                        {fixture}
                    </button>
                ))}
                <button
                    type='button'
                    aria-pressed={manualMode}
                    className={panelButton}
                    onClick={() => setManualMode((on) => !on)}
                >
                    manual
                </button>
                <button
                    type='button'
                    className={panelButton}
                    onClick={() => setResets((count) => count + 1)}
                >
                    reset
                </button>
            </div>
        </div>
    );
};

export default DevBoard;
