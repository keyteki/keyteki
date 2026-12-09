import React from 'react';
import { useTranslation } from 'react-i18next';
import { CloseButton } from '@heroui/react';
import Notice from './Notice';

const ApiStatus = ({ state, onClose }) => {
    const { t } = useTranslation();

    if (!state || state.loading) {
        return null;
    }

    const message =
        typeof state.message === 'object' ? (
            <ul>
                {Object.values(state.message).map((text, index) => (
                    <li key={index}>{t(text)}</li>
                ))}
            </ul>
        ) : (
            t(state.message)
        );

    return (
        <div className='flex items-center gap-2 border border-gold-line bg-frame px-4 py-3 sm:px-5'>
            <Notice kind={state.success ? 'success' : 'error'} className='min-w-0 flex-1'>
                {message}
            </Notice>
            {onClose && (
                <CloseButton
                    aria-label={t('Close status')}
                    className='text-ink-dim'
                    onPress={onClose}
                />
            )}
        </div>
    );
};

export default ApiStatus;
