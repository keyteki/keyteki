import React from 'react';
import { useTranslation } from 'react-i18next';

import { useTyping } from './typingStore';

const TypingNote = ({ className, style }) => {
    const { t } = useTranslation();
    const typing = useTyping();

    return (
        <div aria-live='polite' className={className} style={style}>
            {typing.length > 0 && (
                <span className='block truncate text-xs italic'>
                    {typing.length === 1
                        ? t('{{name}} is typing…', { name: typing[0] })
                        : t('Several people are typing…')}
                </span>
            )}
        </div>
    );
};

export default TypingNote;
