import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import IdentityCardImage from '../../Decks/IdentityCardImage';

export const tokenImageUrl = (locale, image) =>
    `/img/cards/${locale === 'en' ? '' : locale}/${image}.png`;

const IdentityStack = ({
    player,
    absent,
    cardBack,
    showDeckName,
    showAccolades,
    onMouseOver,
    onMouseOut
}) => {
    const { t, i18n } = useTranslation();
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

    const tokenImage = token && tokenImageUrl(i18n.language, token.image);
    const zoomToken = () =>
        onMouseOver({
            image: <img src={tokenImage} alt={t(token.name)} className='block h-full w-full' />,
            size: 'normal'
        });

    return (
        <div
            className={classNames('identity-stack', { 'has-token': token })}
            data-identity=''
            title={shown ? deck.name : undefined}
        >
            {token && (
                <img
                    className='identity-token'
                    data-token-card=''
                    src={tokenImage}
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
