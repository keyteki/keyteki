import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useTyping } from './typingStore';

const TypingNote = ({ className }) => {
    const { t } = useTranslation();
    const typing = useTyping();

    if (typing.length === 0) {
        return null;
    }

    return (
        <div role='status' className={classNames('truncate text-xs italic', className)}>
            {typing.length === 1
                ? t('{{name}} is typing…', { name: typing[0] })
                : t('Several people are typing…')}
        </div>
    );
};

export default TypingNote;
