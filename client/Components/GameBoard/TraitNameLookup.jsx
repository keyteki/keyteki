import React from 'react';
import { useTranslation } from 'react-i18next';

import TypeaheadLookup from './TypeaheadLookup';

/**
 * @typedef TraitNameLookupProps
 * @property {object[]} cards map of card id to cards
 * @property {function(Object): void} onValueSelected Called when a card is selected
 */

/**
 * @param {TraitNameLookupProps} props
 */
const TraitNameLookup = (props) => {
    const { t, i18n } = useTranslation();
    const traits = new Set(
        Object.values(props.cards).flatMap((card) =>
            (card.traits || []).map((trait) => trait.trim())
        )
    );

    const options = [...traits]
        .map((trait) => ({ label: t(`trait.${trait}`, { defaultValue: trait }), value: trait }))
        .sort((a, b) => a.label.localeCompare(b.label, i18n.language));

    return <TypeaheadLookup values={options} onValueSelected={props.onValueSelected} />;
};

TraitNameLookup.displayName = 'TraitNameLookup';
export default TraitNameLookup;
