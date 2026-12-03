import React from 'react';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../../constants';
import IdentityCardImage from '../../Decks/IdentityCardImage';

const IdentityStack = ({
    player,
    cardBack,
    showDeckName,
    showAccolades,
    onMouseOver,
    onMouseOut
}) => {
    const { t } = useTranslation();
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

    return (
        <div className='identity-stack' data-identity='' title={shown ? deck.name : undefined}>
            <div className='identity-face' onMouseOver={zoom} onMouseOut={onMouseOut}>
                {shown ? (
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
