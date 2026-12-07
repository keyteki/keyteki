import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import AlertPanel from '../Components/Site/AlertPanel';
import Page from '../Components/Site/Page';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import { useNavigate } from 'react-router-dom';

import { useLogoutAccountMutation } from '../redux/api';
import {
    gameCloseRequested,
    lobbyConnectRequested,
    lobbyDisconnectRequested
} from '../redux/socketActions';

const Logout = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const loggedOut = useSelector((state) => state.account.loggedOut);
    const refreshToken = useSelector((state) => state.auth.refreshToken);
    const hasLobbySocket = useSelector((state) => !!state.lobby.socket);
    const hasGameSocket = useSelector((state) => !!state.games.socket);
    const [logoutAccount, logoutState] = useLogoutAccountMutation();

    useEffect(() => {
        if (!refreshToken) {
            navigate('/');
            return;
        }

        if (hasLobbySocket) {
            dispatch(lobbyDisconnectRequested());
        }

        if (hasGameSocket) {
            dispatch(gameCloseRequested());
        }

        logoutAccount({ tokenId: refreshToken.id });
    }, [dispatch, hasGameSocket, hasLobbySocket, logoutAccount, navigate, refreshToken]);

    useEffect(() => {
        if (loggedOut) {
            dispatch(lobbyConnectRequested());
            navigate('/');
        }
    }, [dispatch, loggedOut, navigate]);

    const errorBar = logoutState.isError ? (
        <AlertPanel
            type='error'
            message={t(logoutState.error?.data?.message || 'Unable to log out')}
        />
    ) : null;

    return (
        <Page size='narrow'>
            {errorBar ?? (
                <LoadingSpinner label={t('Logging you out of your account, please wait...')} />
            )}
        </Page>
    );
};

Logout.displayName = 'Logout';

export default Logout;
