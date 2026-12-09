import {
    faFlagCheckered,
    faHourglassEnd,
    faHourglassHalf,
    faHourglassStart
} from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import Icon from '../Icon';
import ClockDigits from './ClockDigits';
import { formatTime, timeOf } from './clockTime';
import useNow from './useNow';

const lowTime = 5 * 60;

const GameClock = ({ className }) => {
    const { t } = useTranslation();
    const game = useSelector((state) => state.lobby.currentGame);
    const limit = game?.useGameTimeLimit ? game.gameTimeLimitTime : undefined;
    const startedAt = timeOf(limit ? game.gameTimeLimitStartedAt : game?.startedAt);
    const finishedAt = timeOf(game?.finishedAt);
    const shown = !!limit || !!startedAt;
    const now = useNow(shown && !!startedAt && !finishedAt);

    if (!shown) {
        return null;
    }

    const played = startedAt ? Math.max(0, (finishedAt ?? now) - startedAt) : 0;
    const seconds = limit
        ? Math.max(0, Math.ceil((limit * 60000 - played) / 1000))
        : Math.floor(played / 1000);
    const ended = !!finishedAt;
    const [icon, title] = ended
        ? [faFlagCheckered, t('Game over')]
        : !limit
          ? [undefined, t('Time played')]
          : seconds === 0
            ? [faHourglassEnd, t('Time is up')]
            : startedAt
              ? [faHourglassHalf, t('Game time left')]
              : [faHourglassStart, t('Game time left (starts after setup)')];

    return (
        <span
            data-game-clock={limit ? 'limit' : 'played'}
            title={title}
            className={classNames(
                'flex shrink-0 items-center gap-1 whitespace-nowrap px-2 font-display leading-none',
                limit
                    ? ['text-lg font-semibold', seconds < lowTime ? 'text-danger' : 'text-ink']
                    : 'text-base text-ink-faint',
                className
            )}
        >
            {icon && <Icon icon={icon} className='text-[0.75em]' />}
            <ClockDigits time={formatTime(seconds, !!limit && limit >= 60)} />
        </span>
    );
};

export default GameClock;
