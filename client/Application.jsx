import classNames from 'classnames';
import { toast } from '@heroui/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';

import ErrorBoundary from './Components/Site/ErrorBoundary';
import BoardNavBar from './Components/Navigation/BoardNavBar';
import Navigation from './Components/Navigation/Navigation';
import { hidesNavbar } from './Components/GameBoard/Adaptive/adaptiveScale';
import { useBoardLayoutMode } from './boardLayoutStore';
import AppRoutes from './AppRoutes';
import { tryParseJSON } from './util.jsx';
import AlertPanel from './Components/Site/AlertPanel';
import TermsNotice from './Components/Site/TermsNotice';
import WarningNotice from './Components/Site/WarningNotice';
import { authActions, setAuthTokens } from './redux/slices/authSlice';
import {
    useGetCardsQuery,
    useGetFactionsQuery,
    useGetStandaloneDecksQuery,
    useVerifyAuthenticationMutation
} from './redux/api';
import { lobbyAuthenticateRequested, lobbyConnectRequested } from './redux/socketActions';
import { lobbyActions } from './redux/slices/lobbySlice';

import { boardBackgroundUrl } from './backgrounds';

const Application = () => {
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const location = useLocation();
    const navigate = useNavigate();
    const bgRef = useRef(null);
    const [incompatibleBrowser, setIncompatibleBrowser] = useState(false);
    const [cannotLoad, setCannotLoad] = useState(false);
    const prevWindowBlurred = useRef(null);

    const currentGame = useSelector((state) => state.lobby.currentGame);
    const user = useSelector((state) => state.account.user);
    const windowBlurred = useSelector((state) => state.lobby.windowBlurred);
    const loginExpired = useSelector((state) => state.auth.expired);
    const chatBannedNotices = useSelector((state) => state.lobby.chatBannedNotices);
    const renamedTo = useSelector((state) => state.auth.renamedTo);

    const expiredByRedirect = new URLSearchParams(location.search).has('expired');

    useEffect(() => {
        if (loginExpired || expiredByRedirect) {
            toast.warning(t('Your session has expired. Please log in again.'));
        }
        if (loginExpired) {
            dispatch(authActions.expiryNoticed());
        }
        if (expiredByRedirect) {
            navigate(location.pathname, { replace: true });
        }
    }, [dispatch, expiredByRedirect, location.pathname, loginExpired, navigate, t]);

    useEffect(() => {
        if (renamedTo) {
            toast.warning(
                t('A moderator changed your username to {{name}}. Please log in again.', {
                    name: renamedTo
                }),
                { timeout: 0 }
            );
            dispatch(authActions.renameNoticed());
        }
    }, [dispatch, renamedTo, t]);

    useEffect(() => {
        if (chatBannedNotices > 0) {
            toast.danger(t('A moderator has stopped you from chatting'));
        }
    }, [chatBannedNotices, t]);

    const [verifyAuthentication] = useVerifyAuthenticationMutation();
    useGetCardsQuery();
    useGetFactionsQuery();
    useGetStandaloneDecksQuery();

    useEffect(() => {
        if (!localStorage) {
            setIncompatibleBrowser(true);
        } else {
            try {
                const token = localStorage.getItem('token');
                const refreshToken = localStorage.getItem('refreshToken');
                if (refreshToken) {
                    const parsedToken = tryParseJSON(refreshToken);
                    if (parsedToken) {
                        dispatch(setAuthTokens({ token, refreshToken: parsedToken }));
                        verifyAuthentication()
                            .unwrap()
                            .then(() => {
                                dispatch(lobbyAuthenticateRequested());
                            })
                            .catch(() => {});
                    }
                }
            } catch (error) {
                setCannotLoad(true);
            }
        }

        dispatch(lobbyConnectRequested());

        const onFocusChange = (event) => {
            if (event.type === 'blur') {
                dispatch(lobbyActions.windowBlur());
            } else {
                dispatch(lobbyActions.windowFocus());
            }
        };

        window.addEventListener('focus', onFocusChange);
        window.addEventListener('blur', onFocusChange);

        return () => {
            window.removeEventListener('focus', onFocusChange);
            window.removeEventListener('blur', onFocusChange);
        };
    }, [dispatch, verifyAuthentication]);

    const blinkTab = useCallback(() => {
        if (!currentGame || !currentGame.players) {
            return;
        }

        if (Object.keys(currentGame.players).length < 2) {
            return;
        }

        const activePlayer = Object.values(currentGame.players).find((x) => x.activePlayer);
        if (
            document.title !== 'Alert!' &&
            activePlayer &&
            user &&
            activePlayer.name === user.username
        ) {
            const oldTitle = document.title;
            const msg = 'Alert!';
            let timeoutId = false;

            const blink = function () {
                document.title = document.title === msg ? oldTitle : msg;

                if (document.hasFocus()) {
                    document.title = oldTitle;
                    clearInterval(timeoutId);
                }
            };

            if (!timeoutId) {
                timeoutId = setInterval(blink, 500);
            }
        }
    }, [currentGame, user]);

    useEffect(() => {
        const previous = prevWindowBlurred.current;
        if (previous === null || !previous || windowBlurred) {
            blinkTab();
        }
        prevWindowBlurred.current = windowBlurred;
    }, [blinkTab, windowBlurred]);

    const path = location?.pathname || '/';
    const boardFillsScreen = hidesNavbar(useBoardLayoutMode());
    const gameBoardVisible = currentGame && currentGame.started && path === '/play';

    // Scenario dev mode: the gamenode auto-joins test0/test1 to a game on
    // startup and on `r` reset. Bounce the client to /play so they don't have
    // to manually refresh from the lobby.
    useEffect(() => {
        if (currentGame && currentGame.scenario && path !== '/play') {
            navigate('/play', { replace: true });
        }
    }, [currentGame, navigate, path]);

    useEffect(() => {
        if (!bgRef.current) {
            return;
        }

        if (gameBoardVisible && user?.settings) {
            bgRef.current.style.backgroundImage = `url('${boardBackgroundUrl(user.settings)}')`;
            return;
        }

        bgRef.current.style.backgroundImage = '';
    }, [gameBoardVisible, user]);

    let component = <AppRoutes user={user} currentGame={currentGame} />;

    if (incompatibleBrowser) {
        component = (
            <AlertPanel
                type='error'
                message='Your browser does not provide the required functionality for this site to work.  Please upgrade your browser.  The site works best with a recent version of Chrome, Safari or Firefox.'
            />
        );
    } else if (cannotLoad) {
        component = (
            <AlertPanel
                type='error'
                message='This site requires the ability to store cookies and local site data to function.  Please enable these features to use the site.'
            />
        );
    }

    return (
        <>
            {boardFillsScreen ? <BoardNavBar user={user} /> : <Navigation user={user} />}
            <main
                ref={bgRef}
                className={classNames(
                    'site-bg absolute inset-x-0 bottom-0 overflow-y-auto bg-cover bg-center bg-no-repeat',
                    boardFillsScreen ? 'top-0' : 'top-12'
                )}
            >
                <div className='mx-auto h-full w-full px-1 sm:px-2 lg:max-w-[92vw] 2xl:max-w-screen-2xl'>
                    <ErrorBoundary
                        navigate={navigate}
                        errorPath={path}
                        message={"We're sorry - something's gone wrong."}
                    >
                        {component}
                    </ErrorBoundary>
                </div>
            </main>
            <TermsNotice user={user} />
            {user && !user.mustAcceptTerms && !currentGame?.started && (
                <WarningNotice userId={user.id} />
            )}
        </>
    );
};

Application.displayName = 'Application';

export default Application;
