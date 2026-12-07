import { createSlice } from '@reduxjs/toolkit';
import { api } from '../api';

const initialState = {};

const gamesSlice = createSlice({
    name: 'games',
    initialState,
    reducers: {
        socketConnecting: (state, action) => {
            state.connecting = true;
            state.connected = false;
            state.lost = undefined;
            state.gameHost = action.payload.host;
            state.socket = action.payload.socket;
        },
        socketConnected: (state, action) => {
            state.socket = action.payload.socket;
            state.connecting = false;
            state.connected = true;
            state.lost = undefined;
        },
        socketConnectError: (state, action) => {
            state.connecting = false;
            state.connected = false;
            if (state.lost) {
                state.lost.trying = false;
                state.lost.error = typeof action.payload === 'string' ? action.payload : undefined;
            }
        },
        socketDisconnected: {
            reducer: (state, action) => {
                state.connecting = false;
                state.connected = false;
                state.lost = action.payload.reason
                    ? { ...action.payload, attempts: 0, trying: false }
                    : undefined;
            },
            prepare: (reason, at = Date.now()) => ({ payload: { reason, at } })
        },
        socketReconnecting: (state) => {
            state.connecting = true;
            state.connected = false;
            if (state.lost) {
                state.lost.attempts += 1;
                state.lost.trying = true;
                state.lost.retryAt = undefined;
            }
        },
        socketRetryScheduled: (state, action) => {
            if (state.lost) {
                state.lost.retryAt = action.payload;
            }
        },
        socketReconnected: (state) => {
            state.connecting = false;
            state.connected = true;
            state.lost = undefined;
        },
        socketConnectFailed: (state) => {
            state.connecting = false;
            state.connected = false;
            state.gameHost = undefined;
        },
        socketClosed: (state) => {
            state.connected = false;
            state.connecting = false;
            state.lost = undefined;
            state.gameHost = undefined;
            state.socket = undefined;
        },
        reconnectNow: () => {},
        handoffReceived: (state, action) => {
            state.gameId = action.payload.gameId;
        },
        responseTimeReceived: (state, action) => {
            state.responseTime = action.payload;
        },
        userGamesReceived: (state, action) => {
            state.games = action.payload.games;
        }
    },
    extraReducers: (builder) => {
        builder.addMatcher(api.endpoints.getUserGames.matchFulfilled, (state, action) => {
            state.games = action.payload.games;
        });
    }
});

export const gamesActions = gamesSlice.actions;
export default gamesSlice.reducer;
