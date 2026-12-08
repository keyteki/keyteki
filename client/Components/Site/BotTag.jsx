import React from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { faRobot } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import Tag from './Tag';

export const isBot = (player) => player?.role === 'bot' || player?.user?.role === 'bot';

const BotTag = ({ role, iconOnly, className }) => {
    const { t } = useTranslation();

    if (role !== 'bot') {
        return null;
    }

    if (iconOnly) {
        return (
            <Icon
                icon={faRobot}
                label={t('This player is an AI bot')}
                className={classNames('shrink-0 text-warning', className)}
            />
        );
    }

    return (
        <span title={t('This player is an AI bot')} className='inline-flex shrink-0'>
            <Tag tone='warning' className={classNames('gap-1', className)}>
                <Icon icon={faRobot} className='text-[0.9em]' />
                {t('Bot')}
            </Tag>
        </span>
    );
};

export default BotTag;
