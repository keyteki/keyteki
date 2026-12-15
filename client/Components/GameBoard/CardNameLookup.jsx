import React, { useState, useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import Typeahead from '../Form/Typeahead';

/**
 * @typedef CardNameLookupProps
 * @property {object[]} cards map of card id to cards
 * @property {function(Object): void} useState Called when a card name is selected
 */

/**
 * @param {CardNameLookupProps} props
 */
const CardNameLookup = (props) => {
    const { i18n } = useTranslation();
    const [cardName, setCardName] = useState();
    const typeheadRef = useRef(null);

    const language = i18n.language;
    const optionsByLabel = new Map();
    for (const card of Object.values(props.cards)) {
        const label = (language !== 'en' && card.locale?.[language]?.name) || card.name;
        if (!optionsByLabel.has(label)) {
            optionsByLabel.set(label, { label, value: card.name });
        }
    }

    const options = [...optionsByLabel.values()].sort((a, b) =>
        a.label.localeCompare(b.label, language)
    );

    const onDoneClick = () => {
        if (cardName) {
            props.onCardSelected(cardName);
            typeheadRef.current?.clear();
        }
    };

    return (
        <div>
            <Typeahead
                labelKey={'label'}
                ref={typeheadRef}
                id={props.id || 'card-name-lookup'}
                options={options}
                dropup
                onChange={(selected) => setCardName(selected[0]?.value)}
            />
            <button
                type='button'
                onClick={onDoneClick}
                className='rounded-md border border-border/70 bg-surface-secondary/55 px-3 py-1.5 text-sm text-foreground transition hover:bg-surface-secondary/75'
            >
                <Trans>Done</Trans>
            </button>
        </div>
    );
};

CardNameLookup.displayName = 'CardNameLookup';
export default CardNameLookup;
