import React from 'react';
import { useTranslation } from 'react-i18next';
import Frame from './Frame';
import Notice from './Notice';

const ErrorMessage = ({ title, message, details }) => {
    const { t } = useTranslation();

    return (
        <div className='mx-auto w-full max-w-110 px-2 py-4 sm:px-4 sm:py-6'>
            <Frame title={title ?? t('Something went wrong')}>
                <Notice kind='error'>{message}</Notice>
                {details && (
                    <pre className='max-h-[60vh] select-text overflow-auto whitespace-pre-wrap wrap-break-word rounded bg-well p-2 text-left text-xs text-danger'>
                        {details}
                    </pre>
                )}
            </Frame>
        </div>
    );
};

export default ErrorMessage;
