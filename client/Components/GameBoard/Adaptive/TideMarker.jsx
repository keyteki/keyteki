import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import { useLayoutMode } from './useBoardLayout';

const TideMarker = ({ tide = 'neutral', canRaise, onRaise, onMouseOver, onMouseOut }) => {
    const { t, i18n } = useTranslation();
    const pill = useLayoutMode() === 'narrow';
    const image = Constants.TideImages.card[i18n.language] ?? Constants.TideImages.card.en;
    const label = t(`${tide}-tide`);

    const zoom = () =>
        onMouseOver({
            image: <img src={image} alt={label} className='block h-full w-full' />,
            size: `tide-${tide}`
        });

    return (
        <button
            type='button'
            data-tide={tide}
            className={classNames('tide-marker', pill ? 'as-pill' : 'as-card', {
                'can-raise': canRaise
            })}
            aria-label={canRaise ? `${label}: ${t('Raise the tide')}` : label}
            title={label}
            disabled={!canRaise}
            onClick={canRaise ? onRaise : undefined}
            onMouseOver={pill ? undefined : zoom}
            onMouseOut={pill ? undefined : onMouseOut}
        >
            {pill ? (
                <>
                    <img src={Constants.TideImages[tide]} alt='' />
                    <span>{label}</span>
                    {canRaise && <span className='tide-raise'>{t('Raise')}</span>}
                </>
            ) : (
                <img src={image} alt='' draggable={false} />
            )}
        </button>
    );
};

export default TideMarker;
