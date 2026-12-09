import { authActions, setAuthTokens } from './slices/authSlice';

const attempts = 4;
const retryDelay = 3000;
const renewWithin = 30 * 1000;

class Refused extends Error {}

export const expiresAt = (token) => {
    try {
        const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const { exp } = JSON.parse(atob(payload));
        return typeof exp === 'number' ? exp * 1000 : 0;
    } catch {
        return 0;
    }
};

const isFresh = (token) => !!token && expiresAt(token) - Date.now() > renewWithin;

const requestToken = async (refreshToken) => {
    const response = await fetch('/api/account/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: refreshToken })
    });
    // Retrying would only spend more of the limit
    if (response.status === 429) {
        throw new Refused();
    }
    if (!response.ok) {
        throw new Error(`Token refresh failed with status ${response.status}`);
    }
    return response.json();
};

// Retried as the lobby may be restarting along with the game node
const refresh = async (store) => {
    const { refreshToken } = store.getState().auth;
    if (!refreshToken) {
        return;
    }

    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            const result = await requestToken(refreshToken);
            if (store.getState().auth.refreshToken?.id !== refreshToken.id) {
                return;
            }
            if (result.success) {
                store.dispatch(
                    setAuthTokens({ token: result.token, refreshToken, user: result.user })
                );
            } else {
                store.dispatch(authActions.clearAuthTokens({ expired: true }));
            }
            return;
        } catch (error) {
            if (error instanceof Refused) {
                return;
            }
            if (attempt < attempts) {
                await new Promise((resolve) => setTimeout(resolve, retryDelay));
            }
        }
    }
};

let refreshing;
const refreshAuthToken = (store) => {
    if (!refreshing) {
        refreshing = refresh(store).finally(() => (refreshing = undefined));
    }
    return refreshing;
};

// The token expires within minutes, so a socket reconnecting later needs a new one
export const createSocketAuth = (store, extra = {}) => {
    let handshakes = 0;

    return async (send) => {
        const handshake = ++handshakes;
        if (handshake > 1 && !isFresh(store.getState().auth.token)) {
            await refreshAuthToken(store);
        }
        if (handshake === handshakes) {
            send({ ...extra, token: store.getState().auth.token || undefined });
        }
    };
};
