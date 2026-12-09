import {
    faDownLeftAndUpRightToCenter,
    faUpRightAndDownLeftFromCenter
} from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { canFullscreen, toggleFullscreen, useFullscreen } from '../../fullscreen';
import Icon from '../Icon';

const FullscreenButton = ({ className }) => {
    const { t } = useTranslation();
    const full = useFullscreen();
    if (!canFullscreen()) {
        return null;
    }
    const label = full ? t('Leave full screen') : t('Full screen');
    return (
        <button
            type='button'
            title={label}
            aria-label={label}
            className={classNames('text-gold transition-colors hover:text-ink', className)}
            onClick={toggleFullscreen}
        >
            <Icon icon={full ? faDownLeftAndUpRightToCenter : faUpRightAndDownLeftFromCenter} />
        </button>
    );
};

export default FullscreenButton;
