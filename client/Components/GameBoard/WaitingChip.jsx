import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@heroui/react';

import { useWaitingForServer } from './serverWait';

const WaitingChip = ({ inline = false }) => {
    const { t } = useTranslation();
    const waiting = useWaitingForServer();

    if (!waiting) {
        return null;
    }

    return (
        <div
            role='status'
            className={classNames(
                'flex items-center justify-center gap-1.5 text-xs text-ink-faint',
                !inline && 'mt-2'
            )}
        >
            <Spinner size='sm' color='current' className='size-3.5 text-warning' />
            {t('Waiting for the server…')}
        </div>
    );
};

export default WaitingChip;
