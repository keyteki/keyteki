import classNames from 'classnames';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import IdentityCardImage from '../../Decks/IdentityCardImage';

// Keep in step with the image paths in CardImage
const tokenImageUrl = (locale, image) =>
    `/img/cards/${locale === 'en' ? '' : `${locale}/`}${image.replace(/\*/g, '_')}.png`;

// Falls back to the English image when there is none for the language
export const TokenImage = ({ image, ...props }) => {
    const { i18n } = useTranslation();
    const localised = tokenImageUrl(i18n.language, image);
    const english = tokenImageUrl('en', image);
    const [failed, setFailed] = useState(null);

    return (
        <img
            {...props}
            src={failed === localised ? english : localised}
            onError={() => setFailed(localised)}
        />
    );
};

const IdentityStack = ({
    player,
    absent,
    cardBack,
    showDeckName,
    showAccolades,
    onMouseOver,
    onMouseOut
}) => {
    const { t } = useTranslation();
    const token = player.tokenCard;
    const deck = player.deckData || {};
    const house = player.activeHouse;
    const shown = !!deck.name && showDeckName;

    const zoom = () =>
        shown &&
        onMouseOver({
            image: <IdentityCardImage deck={deck} size='x-large' showAccolades={showAccolades} />,
            size: 'x-large',
            orientation: 'horizontal',
            zoomClass: 'identity-zoom-card'
        });

    const zoomToken = () =>
        onMouseOver({
            image: (
                <TokenImage
                    image={token.image}
                    alt={t(token.name)}
                    className='block h-full w-full'
                />
            ),
            size: 'normal'
        });

    return (
        <div
            className={classNames('identity-stack', { 'has-token': token })}
            data-identity=''
            title={shown ? deck.name : undefined}
        >
            {token && (
                <TokenImage
                    className='identity-token'
                    data-token-card=''
                    image={token.image}
                    alt={t(token.name)}
                    title={t(token.name)}
                    onMouseOver={zoomToken}
                    onMouseOut={onMouseOut}
                />
            )}
            <div
                className={classNames('identity-face', { empty: absent })}
                onMouseOver={zoom}
                onMouseOut={onMouseOut}
            >
                {absent ? null : shown ? (
                    <IdentityCardImage deck={deck} size='normal' showAccolades={showAccolades} />
                ) : (
                    cardBack
                )}
            </div>
            {house && (
                <img
                    className='identity-house'
                    src={Constants.HouseIconPaths[house]}
                    alt={t(house)}
                    title={t(house)}
                />
            )}
        </div>
    );
};

export default IdentityStack;
