import React from 'react';
import { Spinner } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';

const LoadingSpinner = ({ label, className, size }) => {
    const { t } = useTranslation();
    const text = label === undefined ? t('Loading...') : label;

    return (
        <div
            role='status'
            className={classNames(
                className,
                'flex h-full flex-col items-center justify-center gap-2 text-sm text-ink-dim'
            )}
        >
            <Spinner color='current' size={size} />
            {text && <span>{text}</span>}
        </div>
    );
};

export default LoadingSpinner;
