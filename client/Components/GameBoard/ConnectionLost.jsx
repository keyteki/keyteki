import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@heroui/react';
import classNames from 'classnames';

import { gamesActions } from '../../redux/slices/gamesSlice';

export const lostShownAfter = 750;

const causes = {
    'io server disconnect': 'The game server closed the connection.',
    'ping timeout': 'The game server stopped responding.',
    'transport close': 'The connection to the game server dropped.',
    'transport error': 'The connection to the game server failed.'
};

const useOnline = () => {
    const [online, setOnline] = useState(() => navigator.onLine !== false);
    useEffect(() => {
        const update = () => setOnline(navigator.onLine !== false);
        window.addEventListener('online', update);
        window.addEventListener('offline', update);
        return () => {
            window.removeEventListener('online', update);
            window.removeEventListener('offline', update);
        };
    }, []);
    return online;
};

const useNow = (running) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!running) {
            return;
        }
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(timer);
    }, [running]);
    return now;
};

const duration = (ms) => {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// The socket does not try again by itself when the server closed it, until a reconnect it is asked for fails
const retries = (lost) => lost.reason !== 'io server disconnect' || lost.attempts > 0;

const status = (t, lost, online, now) => {
    if (lost.trying) {
        return lost.attempts > 1
            ? t('Reconnecting (attempt {{attempt}})…', { attempt: lost.attempts })
            : t('Reconnecting…');
    }
    if (!online) {
        return t('Waiting for your device to come back online.');
    }
    if (!retries(lost)) {
        return t('It will not reconnect by itself.');
    }
    const seconds =
        lost.retryAt === undefined
            ? undefined
            : Math.max(1, Math.ceil((lost.retryAt - now) / 1000));
    if (lost.attempts === 0) {
        return seconds === undefined
            ? t('Reconnecting shortly.')
            : t('Reconnecting in {{seconds}}s.', { seconds });
    }
    return seconds === undefined
        ? t('Attempt {{attempt}} failed. Trying again shortly.', { attempt: lost.attempts })
        : t('Attempt {{attempt}} failed. Trying again in {{seconds}}s.', {
              attempt: lost.attempts,
              seconds
          });
};

const overlayButton = (primary) =>
    classNames(
        'rounded-sm border border-action px-4 py-1.5 text-sm font-medium text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        primary ? 'bg-action/25 enabled:hover:bg-action/35' : 'bg-panel/80 enabled:hover:bg-quiet'
    );

const ConnectionLost = () => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const lost = useSelector((state) => state.games.lost);
    const online = useOnline();
    const now = useNow(!!lost);
    const shown = !!lost && now - lost.at >= lostShownAfter;

    useEffect(() => {
        if (lost && online) {
            dispatch(gamesActions.reconnectNow());
        }
        // eslint-disable-next-line @eslint-react/exhaustive-deps
    }, [online]);

    if (!shown) {
        return null;
    }

    // Outside the board, to be over its panels and flying cards, and under the dev board's controls
    return createPortal(
        <div
            role='alertdialog'
            aria-modal='true'
            aria-labelledby='connection-lost-title'
            className='fixed inset-0 z-1500 flex flex-col items-center justify-center gap-3 bg-panel/90 px-4 text-center backdrop-blur-[3px]'
        >
            <h2 id='connection-lost-title' className='font-display text-xl font-semibold text-gold'>
                {t('Connection lost')}
            </h2>
            <p className='max-w-full text-balance text-sm font-semibold leading-snug text-ink-dim'>
                {online
                    ? t(causes[lost.reason] || 'The connection to the game server dropped.')
                    : t('Your device is offline.')}
            </p>
            <p
                aria-live='polite'
                className='flex max-w-full items-center gap-2 rounded-full border border-danger/40 bg-panel/90 px-4 py-1.5 text-sm font-medium text-ink shadow-lg'
            >
                {lost.trying && (
                    <Spinner size='sm' color='current' className='size-3.5 text-warning' />
                )}
                <span className='contents'>{status(t, lost, online, now)}</span>
            </p>
            <p className='text-xs text-ink-faint'>
                {t('Disconnected for {{time}}', { time: duration(now - lost.at) })}
                {lost.error && !lost.trying && ` · ${lost.error}`}
            </p>
            <div className='mt-1 flex flex-wrap justify-center gap-2'>
                <button
                    type='button'
                    className={overlayButton(true)}
                    disabled={lost.trying}
                    onClick={() => dispatch(gamesActions.reconnectNow())}
                >
                    {t('Reconnect now')}
                </button>
                <button
                    type='button'
                    className={overlayButton(false)}
                    onClick={() => navigate('/')}
                >
                    {t('Go to home page')}
                </button>
            </div>
            {retries(lost) && (
                <p className='max-w-xs text-balance text-xs leading-snug text-ink-faint'>
                    {t('It keeps trying to reconnect meanwhile.')}
                </p>
            )}
        </div>,
        document.body
    );
};

export default ConnectionLost;
