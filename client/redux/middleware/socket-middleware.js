import { createNextState } from '@reduxjs/toolkit';
import { io } from 'socket.io-client';
import * as jsondiffpatch from 'jsondiffpatch';

import { gamesActions } from '../slices/gamesSlice';
import { lobbyActions } from '../slices/lobbySlice';
import { userActions } from '../slices/userSlice';
import { adminActions } from '../slices/adminSlice';
import {
    gameCloseRequested,
    gameConnectRequested,
    gameSendMessage,
    gameTyping,
    lobbyAuthenticateRequested,
    lobbyConnectRequested,
    lobbyDisconnectRequested,
    lobbyLeaveGameRequested,
    lobbySendMessage,
    lobbyStartGameRequested
} from '../socketActions';
import { api } from '../api';
import { TAG_TYPES } from '../apiTags';
import { authActions, setAuthTokens } from '../slices/authSlice';
import { createGameChannel } from './gameChannel';
import { createSocketAuth } from '../refreshAuthToken';
import { addClockSample, dropClockSamples, resetClockSync } from '../../clockSync';
import { typingStore } from '../../Components/GameBoard/typingStore';

let lobbySocket;
let gameSocket;
let gameState;
let gameChannel;
let resyncing = false;
let clockTimer;
const clockEvery = 30000;
let lobbyPingTimer;
let lobbyLoginLost = false;
const lobbyPingEvery = 10000;
const refusedRetryFirst = 2000;
const refusedRetryMax = 30000;
const patcher = jsondiffpatch.create({
    objectHash: (obj, index) => {
        return obj.uuid || obj.name || obj.id || obj._id || '$$index:' + index;
    }
});

const lobbyMessages = [
    'newgame',
    'removegame',
    'updategame',
    'games',
    'users',
    'newuser',
    'userleft',
    'lobbychat',
    'nochat',
    'passworderror',
    'lobbymessages',
    'banner',
    'motd',
    'cleargamestate',
    'gameerror',
    'chatbanned',
    'reportcount'
];

const reportTimeout = 20000;

export const sendReport = (request, { inGame = false } = {}) => {
    const socket = inGame ? gameSocket : lobbySocket;
    if (!socket?.connected) {
        return Promise.resolve({ success: false });
    }

    return new Promise((resolve) => {
        socket.timeout(reportTimeout).emit('report', request, (err, response) => {
            resolve(err || !response ? { success: false } : response);
        });
    });
};

const refreshAndAuthenticateLobbySocket = (store) => {
    store
        .dispatch(api.endpoints.verifyAuthentication.initiate(undefined, { forceRefetch: true }))
        .unwrap()
        .then(() => {
            store.dispatch(lobbyAuthenticateRequested());
        })
        .catch(() => {});
};

// The lobby says who it has this socket logged in as, so a login it has lost is noticed
const pingLobby = (store) => {
    const socket = lobbySocket;
    if (!socket?.connected) {
        return;
    }

    const sent = Date.now();
    socket.volatile.emit('ping', (reply) => {
        if (socket !== lobbySocket) {
            return;
        }
        store.dispatch(lobbyActions.responseTimeReceived(Date.now() - sent));

        // A login just sent may still be looking the user up
        const { auth } = store.getState();
        const lost = !!auth.token && !reply?.username;
        if (lost && lobbyLoginLost) {
            refreshAndAuthenticateLobbySocket(store);
        }
        lobbyLoginLost = lost;
    });
};

export const socketMiddleware = (store) => (next) => (action) => {
    const result = next(action);
    const state = store.getState();

    if (lobbyConnectRequested.match(action)) {
        if (lobbySocket && lobbySocket.connected) {
            return result;
        }

        const sendAuth = createSocketAuth(store, {
            version: import.meta.env.VITE_VERSION || 'Local build'
        });
        let sentToken;

        lobbySocket = io(window.location.origin, {
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            reconnectionAttempts: Infinity,
            auth: (send) =>
                sendAuth((auth) => {
                    sentToken = auth.token;
                    send(auth);
                })
        });

        store.dispatch(lobbyActions.connecting({ socket: lobbySocket }));

        clearInterval(lobbyPingTimer);
        lobbyPingTimer = setInterval(() => pingLobby(store), lobbyPingEvery);

        lobbySocket.on('connect', () => {
            store.dispatch(lobbyActions.connected());
            lobbyLoginLost = false;
            pingLobby(store);

            // The token can be renewed while connecting, when there is no connection to send it on
            const { token } = store.getState().auth;
            if (token && token !== sentToken) {
                lobbySocket.emit('authenticate', token);
            }
        });

        lobbySocket.on('disconnect', () => {
            store.dispatch(lobbyActions.disconnected());
        });

        lobbySocket.io.on('reconnect_attempt', () => {
            store.dispatch(lobbyActions.reconnecting());
        });

        for (const message of lobbyMessages) {
            lobbySocket.on(message, (arg) => {
                store.dispatch(lobbyActions.messageReceived({ message, args: [arg] }));
            });
        }

        lobbySocket.on('gamestate', (game) => {
            const currentState = store.getState();
            store.dispatch(
                lobbyActions.messageReceived({
                    message: 'gamestate',
                    args: [
                        game,
                        currentState.account.user ? currentState.account.user.username : undefined
                    ]
                })
            );
        });

        lobbySocket.on('handoff', (handoff) => {
            const standardPorts = [80, 443];
            let url =
                handoff.address && handoff.address !== 'undefined'
                    ? `//${handoff.address}`
                    : `//${window.location.hostname}`;

            if (handoff.port && !standardPorts.includes(handoff.port)) {
                url += `:${handoff.port}`;
            }

            const { auth, games } = store.getState();
            store.dispatch(gamesActions.handoffReceived(handoff));
            store.dispatch(
                setAuthTokens({
                    token: handoff.authToken,
                    refreshToken: auth.refreshToken,
                    user: handoff.user
                })
            );

            // The lobby hands a player's game off again whenever it authenticates them
            const sameGame =
                !!gameSocket &&
                games.gameId === handoff.gameId &&
                games.gameHost === `${url}/${handoff.name}`;
            if (sameGame && games.lost) {
                if (!games.lost.trying) {
                    store.dispatch(gamesActions.reconnectNow());
                }
                return;
            }
            if (sameGame && (games.connected || games.connecting)) {
                return;
            }

            if (gameSocket && games.gameId !== handoff.gameId) {
                store.dispatch(gameCloseRequested());
            }

            store.dispatch(gameConnectRequested(url, handoff.name));
        });

        lobbySocket.on('reportcount', () => {
            store.dispatch(api.util.invalidateTags([TAG_TYPES.REPORTS]));
        });

        lobbySocket.on('warned', () => {
            store.dispatch(api.util.invalidateTags([TAG_TYPES.WARNINGS]));
        });

        lobbySocket.on('blockedplayerrenamed', (rename) => {
            store.dispatch(userActions.blockedPlayerRenamed(rename));
            store.dispatch(api.util.invalidateTags([TAG_TYPES.BLOCKLIST]));
        });

        lobbySocket.on('renamed', (username) => {
            store.dispatch(authActions.clearAuthTokens({ renamedTo: username }));
        });

        lobbySocket.on('authfailed', () => {
            refreshAndAuthenticateLobbySocket(store);
        });

        lobbySocket.on('nodestatus', (status) => {
            store.dispatch(adminActions.nodeStatusReceived(status));
        });

        lobbySocket.on('removemessage', (messageId, deletedBy) => {
            store.dispatch(
                lobbyActions.messageReceived({
                    message: 'removemessage',
                    args: [messageId, deletedBy]
                })
            );
        });
    }

    if (lobbyDisconnectRequested.match(action)) {
        clearInterval(lobbyPingTimer);
        if (lobbySocket) {
            lobbySocket.closing = true;
            lobbySocket.disconnect();
        }
    }

    if (lobbyAuthenticateRequested.match(action)) {
        if (lobbySocket && state.auth.token) {
            lobbySocket.emit('authenticate', state.auth.token);
        }
    }

    if (lobbySendMessage.match(action)) {
        const { message, args } = action.payload;
        if (lobbySocket) {
            lobbySocket.emit(message, ...args);
        }
    }

    if (lobbyStartGameRequested.match(action)) {
        if (lobbySocket) {
            lobbySocket.emit('startgame', action.payload.gameId);
        }
        store.dispatch(lobbyActions.gameStarting());
    }

    if (lobbyLeaveGameRequested.match(action)) {
        if (lobbySocket) {
            lobbySocket.emit('leavegame', action.payload.gameId);
        }
        store.dispatch(lobbyActions.gameSocketClosed());
        store.dispatch(gamesActions.socketClosed());
    }

    if (gameConnectRequested.match(action)) {
        const { url, name } = action.payload;
        const replaced = gameSocket;
        if (replaced && !replaced.gameClosing) {
            replaced.gameClosing = true;
            setTimeout(() => replaced.close(), 0);
        }
        gameState = undefined;
        resyncing = false;
        gameChannel = createGameChannel({
            store,
            emit: (...args) => gameSocket.emit('game', ...args)
        });
        gameSocket = io(url, {
            path: `/${name}/socket.io`,
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10000,
            auth: createSocketAuth(store)
        });

        // socket.io picks each retry's delay from its backoff without saying what it is, so it is caught here
        // to count down to the next try
        const socket = gameSocket;
        // A socket replaced by a handoff to another game or node closes in its own time, unheard
        const current = () => gameSocket === socket;
        const on = (target, event, handler) =>
            target.on(event, (...args) => current() && handler(...args));
        const backoff = socket.io.backoff;
        const delayOf = backoff.duration.bind(backoff);
        backoff.duration = () => {
            const delay = delayOf();
            if (current()) {
                store.dispatch(gamesActions.socketRetryScheduled(Date.now() + delay));
            }
            return delay;
        };

        store.dispatch(
            gamesActions.socketConnecting({
                host: `${url}/${name}`,
                socket: gameSocket
            })
        );

        const pingClock = () => {
            if (!socket.connected) {
                return;
            }
            const sent = Date.now();
            socket.volatile.emit('clock', (serverTime) => {
                if (gameSocket !== socket) {
                    return;
                }
                const received = Date.now();
                addClockSample({ sent, received, serverTime });
                store.dispatch(gamesActions.responseTimeReceived(received - sent));
            });
        };
        resetClockSync();
        clearInterval(clockTimer);
        clockTimer = setInterval(pingClock, clockEvery);

        let connectedOnce = false;
        let refusals = 0;

        on(socket, 'connect', () => {
            connectedOnce = true;
            refusals = 0;
            gameChannel.reset();
            // The node may have restarted, or be a different one, so a few quick pings find its time
            dropClockSamples();
            [0, 250, 1000, 2000].forEach((wait) => setTimeout(pingClock, wait));
            store.dispatch(gamesActions.socketConnected({ socket: gameSocket }));
        });

        on(socket, 'connect_error', (error) => {
            // Only a game never reached is a failed connection: a failed retry is part of reconnecting
            if (lobbySocket && !connectedOnce) {
                lobbySocket.emit('connectfailed');
            }
            store.dispatch(gamesActions.socketConnectError(error?.message));

            // socket.io leaves a socket the server refused to be connected again by hand, which fetches a new token
            if (!socket.active && !socket.gameClosing) {
                const delay = Math.min(refusedRetryMax, refusedRetryFirst * 2 ** refusals++);
                store.dispatch(gamesActions.socketRetryScheduled(Date.now() + delay));
                setTimeout(() => {
                    if (current() && !socket.active && !socket.gameClosing) {
                        store.dispatch(gamesActions.socketReconnecting());
                        socket.connect();
                    }
                }, delay);
            }
        });

        on(socket, 'disconnect', (reason) => {
            gameState = undefined;
            resyncing = false;
            gameChannel.reset();
            typingStore.reset();
            const closed =
                reason === 'io client disconnect' ||
                socket.gameClosing ||
                !store.getState().lobby.currentGame;
            store.dispatch(gamesActions.socketDisconnected(closed ? undefined : reason));
        });

        on(socket.io, 'reconnect_attempt', () => {
            store.dispatch(gamesActions.socketReconnecting());
        });

        on(socket.io, 'reconnect', () => {
            store.dispatch(gamesActions.socketReconnected());
        });

        on(socket.io, 'reconnect_failed', () => {
            store.dispatch(gamesActions.socketConnectFailed());
        });

        const receiveGameState = (board) => {
            gameState = board;
            gameChannel.receive(board);
        };

        const requestResync = () => {
            gameState = undefined;
            if (!resyncing) {
                resyncing = true;
                gameSocket.emit('resync');
            }
        };

        on(socket, 'gamestate', (board) => {
            resyncing = false;
            receiveGameState(board);
        });

        on(socket, 'gamestatediff', (delta) => {
            if (!gameState) {
                requestResync();
                return;
            }

            let patched;
            try {
                patched = createNextState(gameState, (draft) => {
                    patcher.patch(draft, delta);
                });
            } catch {
                requestResync();
                return;
            }

            receiveGameState(patched);
        });

        on(socket, 'chatbanned', () => {
            store.dispatch(lobbyActions.messageReceived({ message: 'chatbanned', args: [] }));
        });

        on(socket, 'typing', (name) => {
            if (typeof name === 'string') {
                typingStore.note(name);
            }
        });

        on(socket, 'cleargamestate', () => {
            const currentState = store.getState();
            // The game socket's `cleargamestate` for a finished game can arrive
            // *after* the lobby socket has already published a new pending
            // rematch game into `lobby.currentGame`. We only want to clear the
            // slot when it still holds the finished game we're being notified
            // about — not when it has been replaced by the rematch.
            //
            // A finished/in-progress game lives in the slot with `started: true`;
            // a newly created pending rematch arrives with `started: false`
            // (it doesn't flip to started until both players keep and the game
            // socket sends the first gamestate). So:
            //
            //   - !currentGame              -> nothing to clear (no-op).
            //   - currentGame.started       -> still the finished game, clear it.
            //   - currentGame && !started   -> a rematch raced ahead of us; leave it.
            //
            if (!currentState.lobby.currentGame || currentState.lobby.currentGame.started) {
                store.dispatch(lobbyActions.clearGameState());
            }
        });
    }

    if (gameCloseRequested.match(action)) {
        if (gameSocket) {
            gameSocket.gameClosing = true;
            // Defer the actual close to the next macrotask so any in-flight
            // emit() calls dispatched immediately before this (e.g. 'concede'
            // and 'leavegame' from the Leave Game button) have a chance to
            // flush over the transport. Without this, closing on the same
            // tick can drop the just-queued packets and the server never
            // sees the leave — leaving the user "stuck" in the game until
            // they refresh.
            const socketToClose = gameSocket;
            setTimeout(() => socketToClose.close(), 0);
            clearInterval(clockTimer);
        }
        store.dispatch(gamesActions.socketClosed());
        store.dispatch(lobbyActions.gameSocketClosed());
    }

    // Disconnecting first drops any retry the socket has waiting, so this one goes now and the backoff
    // starts again from it if it fails
    if (gamesActions.reconnectNow.match(action) && gameSocket && !gameSocket.connected) {
        gameSocket.disconnect();
        store.dispatch(gamesActions.socketReconnecting());
        gameSocket.connect();
    }

    if (gameTyping.match(action) && gameSocket?.connected) {
        gameSocket.volatile.emit('typing');
    }

    if (gameSendMessage.match(action)) {
        const { message, args } = action.payload;
        // socket.io would hold it and send it on reconnecting, onto a board it was not meant for
        if (gameSocket?.connected) {
            gameChannel.send(message, args);
        }
    }

    return result;
};
