import { configureStore } from '@reduxjs/toolkit';

import { socketMiddleware } from '../../client/redux/middleware/socket-middleware.js';
import { api } from '../../client/redux/api.js';
import account from '../../client/redux/slices/accountSlice.js';
import auth, { setAuthTokens } from '../../client/redux/slices/authSlice.js';
import games, { gamesActions } from '../../client/redux/slices/gamesSlice.js';
import lobby from '../../client/redux/slices/lobbySlice.js';
import { gameConnectRequested, lobbyConnectRequested } from '../../client/redux/socketActions.js';

const sockets = [];

// A class, as the store keeps the socket and would freeze a plain object
class MockSocket {
    constructor(url, options) {
        this.url = url;
        this.options = options;
        this.handlers = {};
        this.io = { on() {}, backoff: { duration: () => 1000 } };
        this.volatile = { emit() {} };
        this.emit = vi.fn();
        this.close = vi.fn();
        this.disconnect = vi.fn();
        this.connect = vi.fn();
    }

    on(event, callback) {
        this.handlers[event] = callback;
    }
}

vi.mock('../../client/flip.js', () => ({ captureCards: () => {} }));

vi.mock('socket.io-client', () => ({
    io: (url, options) => {
        const socket = new MockSocket(url, options);
        sockets.push(socket);
        return socket;
    }
}));

const refreshToken = { id: '1', username: 'test', token: 'r' };

describe('socket logins', function () {
    beforeEach(function () {
        sockets.length = 0;
        vi.useFakeTimers();
        vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null, removeItem() {} });
        this.session = new Map();
        vi.stubGlobal('sessionStorage', {
            setItem: (key, value) => this.session.set(key, value),
            getItem: (key) => this.session.get(key) ?? null,
            removeItem: (key) => this.session.delete(key)
        });
        vi.stubGlobal('window', { location: { origin: 'http://site', hostname: 'site' } });
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: true,
                json: async () => ({ success: true, token: 'renewed', user: { username: 'test' } })
            }))
        );

        this.actions = [];
        this.store = configureStore({
            reducer: { account, auth, games, lobby, [api.reducerPath]: api.reducer },
            middleware: (getDefaultMiddleware) =>
                getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }).concat(
                    api.middleware,
                    socketMiddleware,
                    () => (next) => (action) => {
                        this.actions.push(action.type);
                        return next(action);
                    }
                )
        });
        this.store.dispatch(setAuthTokens({ token: 'first', refreshToken }));
        this.store.dispatch(lobbyConnectRequested());
        this.lobby = sockets[0];
    });

    afterEach(function () {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('renews the token before the lobby reconnects', async function () {
        const send = vi.fn();
        await this.lobby.options.auth(send);
        expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ token: 'first' }));

        await this.lobby.options.auth(send);
        expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ token: 'renewed' }));
        expect(send.mock.calls[1][0].version).toBeDefined();
    });

    it('keeps a token that has a while left to run', async function () {
        const fresh = `h.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 300 }))}.s`;
        this.store.dispatch(setAuthTokens({ token: fresh, refreshToken }));
        const send = vi.fn();
        await this.lobby.options.auth(send);
        await this.lobby.options.auth(send);
        expect(fetch).not.toHaveBeenCalled();
        expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ token: fresh }));
    });

    it('does not try again when refreshing is throttled', async function () {
        fetch.mockResolvedValue({ ok: false, status: 429 });
        await this.lobby.options.auth(() => {});
        await this.lobby.options.auth(() => {});
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(this.store.getState().auth.token).toBe('first');
    });

    it('signs out when the session has been revoked', async function () {
        fetch.mockResolvedValue({ ok: true, json: async () => ({ success: false }) });
        await this.lobby.options.auth(() => {});
        await this.lobby.options.auth(() => {});
        expect(this.store.getState().auth.token).toBeUndefined();
    });

    it('logs the lobby in again with a token renewed while it was connecting', async function () {
        await this.lobby.options.auth(() => {});
        this.lobby.handlers.connect();
        expect(this.lobby.emit).not.toHaveBeenCalled();

        await this.lobby.options.auth(() => {});
        this.store.dispatch(setAuthTokens({ token: 'newer', refreshToken }));
        this.lobby.handlers.connect();
        expect(this.lobby.emit).toHaveBeenCalledWith('authenticate', 'newer');
    });

    it('renews the token before the game reconnects', async function () {
        this.store.dispatch(gameConnectRequested('//node', 'node1'));
        const game = sockets[1];
        const send = vi.fn();
        await game.options.auth(send);
        await game.options.auth(send);
        expect(send).toHaveBeenLastCalledWith({ token: 'renewed' });
    });

    it('signs the page out too when the session has been revoked, and says so', async function () {
        this.store.dispatch({
            type: 'rtkApi/executeMutation/fulfilled',
            payload: { user: { username: 'test' } },
            meta: { arg: { endpointName: 'verifyAuthentication' }, requestStatus: 'fulfilled' }
        });
        fetch.mockResolvedValue({ ok: true, json: async () => ({ success: false }) });
        await this.lobby.options.auth(() => {});
        await this.lobby.options.auth(() => {});
        expect(this.store.getState().account.user).toBeUndefined();
        expect(this.store.getState().auth.expired).toBe(true);
        expect(this.session.get('loginExpired')).toBe('1');
    });

    it('keeps the login when refreshing fails for other reasons', async function () {
        fetch.mockResolvedValue({ ok: false, status: 503 });
        await this.lobby.options.auth(() => {});
        const auth = this.lobby.options.auth(() => {});
        await vi.advanceTimersByTimeAsync(10000);
        await auth;
        expect(this.store.getState().auth.token).toBe('first');
    });

    describe('checking the lobby still has it logged in', function () {
        beforeEach(function () {
            this.pings = [];
            this.lobby.connected = true;
            this.lobby.volatile.emit = (event, callback) => this.pings.push(callback);
            this.lobby.handlers.connect();
            this.checks = () =>
                this.actions.filter((type) => type === 'rtkApi/executeMutation/pending').length;
        });

        // The middleware keeps its lobby socket between specs, and would not open another for a connected one
        afterEach(function () {
            this.lobby.connected = false;
        });

        it('shows how long the lobby took to answer', function () {
            vi.advanceTimersByTime(40);
            this.pings[0]({ username: 'test' });
            expect(this.store.getState().lobby.responseTime).toBe(40);
        });

        it('logs in again once the lobby has twice said it has no login', function () {
            this.pings[0]({});
            expect(this.checks()).toBe(0);

            vi.advanceTimersByTime(10000);
            this.pings[1]({});
            expect(this.checks()).toBe(1);
        });

        it('leaves a logged in socket alone', function () {
            this.pings[0]({ username: 'test' });
            vi.advanceTimersByTime(10000);
            this.pings[1]({ username: 'test' });
            expect(this.checks()).toBe(0);
        });
    });

    describe('being handed off to a game', function () {
        beforeEach(function () {
            this.handOff = (details) => {
                this.actions = [];
                this.lobby.handlers.handoff({
                    name: 'node1',
                    gameId: 'game1',
                    authToken: 'handed-off',
                    ...details
                });
            };
            this.handOff();
            this.game = sockets[1];
            this.game.handlers.connect();
        });

        it('leaves a connection to that game alone', function () {
            this.handOff();
            expect(sockets).toHaveLength(2);
            expect(this.store.getState().games.connected).toBe(true);
        });

        it('connects to another game, closing the one before', function () {
            this.handOff({ gameId: 'game2' });
            vi.advanceTimersByTime(1);
            expect(sockets).toHaveLength(3);
            expect(this.game.close).toHaveBeenCalled();
        });

        it('ignores the socket it replaced', function () {
            this.handOff({ name: 'node2' });
            sockets[2].handlers.connect();
            this.game.handlers.disconnect('io server disconnect');
            expect(this.store.getState().games.connected).toBe(true);
        });

        it('reconnects a lost connection at once, unless it is already trying', function () {
            this.store.dispatch(gamesActions.socketDisconnected('transport close'));

            this.handOff();
            expect(this.actions).toContain(gamesActions.reconnectNow.type);
            expect(sockets).toHaveLength(2);

            this.handOff();
            expect(this.actions).not.toContain(gamesActions.reconnectNow.type);
        });
    });
});
