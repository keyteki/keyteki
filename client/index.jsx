import 'core-js/stable';
import 'regenerator-runtime/runtime';
import './styles/tailwind.css';

import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { Toast } from '@heroui/react';
import configureStore from './configureStore.rtk';
import * as Sentry from '@sentry/react';

import Application from './Application';
import ErrorBoundary from './Components/Site/ErrorBoundary';

import './i18n';
import { initializeTheme } from './theme';
import { keepPulsesInStep } from './pulseClock';

const isProd = import.meta.env.PROD;
const sentryDsn = import.meta.env.VITE_SENTRY_DSN;

if (isProd && sentryDsn) {
    const sentryOptions = {
        dsn: sentryDsn,
        denyUrls: [
            /graph\.facebook\.com/i,
            /connect\.facebook\.net\/en_US\/all\.js/i,
            /eatdifferent\.com\.woopra-ns\.com/i,
            /static\.woopra\.com\/js\/woopra\.js/i,
            /extensions\//i,
            /^chrome:\/\//i,
            /chrome-extension:/i,
            /127\.0\.0\.1:4001\/isrunning/i,
            /webappstoolbarba\.texthelp\.com\//i,
            /metrics\.itunes\.apple\.com\.edgesuite\.net\//i,
            /YoukuAntiAds\.eval/i
        ],
        // Browsers reject a page transition when the tab is hidden or resized, and the page still changes
        ignoreErrors: [
            /Transition was (aborted|skipped)/i,
            /Skipped ViewTransition/i,
            /Skipping view transition/i
        ],
        beforeSend(event, hint) {
            if (
                event.message &&
                event.message.startsWith('Non-Error exception captured') &&
                hint.originalException.error
            ) {
                Sentry.withScope((scope) => {
                    scope.setExtra('nonErrorException', true);
                    Sentry.captureException(hint.originalException.error);
                });
                return null;
            }

            return event;
        },
        release: import.meta.env.VITE_VERSION || 'Local build',
        environment: import.meta.env.MODE,
        // Sentry 11 collects request bodies, cookies and user details unless told not to
        dataCollection: {
            userInfo: false,
            cookies: false,
            httpBodies: [],
            urlQueryParams: false
        }
    };

    Sentry.init(sentryOptions);
}

keepPulsesInStep();

let ApplicationComponent = Application;
let root;
let store;

const render = async () => {
    initializeTheme();
    if (!store) {
        store = configureStore();
    }
    const App = ApplicationComponent;
    if (!root) {
        const container = document.getElementById('component');
        root = createRoot(container);
    }

    const content = isProd ? (
        <ErrorBoundary
            message={
                "We're sorry, a critical error has occured in the client and we're unable to show you anything.  Please try refreshing your browser after filling out a report."
            }
        >
            <App />
        </ErrorBoundary>
    ) : (
        <App />
    );

    root.render(
        <Provider store={store}>
            <BrowserRouter>
                <div className='body'>
                    <Toast.Provider placement='top end' />
                    {content}
                </div>
            </BrowserRouter>
        </Provider>
    );
};

if (!isProd && import.meta.hot) {
    import.meta.hot.accept('./Application', (mod) => {
        ApplicationComponent = mod.default;
        setTimeout(render);
    });
}

render();
