import React, { useState } from 'react';
import { Trans } from 'react-i18next';
import Typeahead from '../Form/Typeahead';

/**
 * @typedef TypeaheadLookupProps
 * @property {{label: string, value: string}[]} values typeahead values
 * @property {function(Object): void} onValueSelected Called when a value is selected
 */

/**
 * @param {TypeaheadLookupProps} props
 */
const TypeaheadLookup = (props) => {
    const [selectedValue, setSelectedValue] = useState();

    const handleDoneClick = () => {
        if (selectedValue) {
            props.onValueSelected(selectedValue);
        }
    };

    return (
        <div>
            <Typeahead
                labelKey={'label'}
                id={props.id || 'typeahead-lookup'}
                options={props.values}
                dropup
                onChange={(selectedValues) => setSelectedValue(selectedValues[0]?.value)}
            />
            <button
                type='button'
                onClick={handleDoneClick}
                className='rounded-md border border-border/70 bg-surface-secondary/55 px-3 py-1.5 text-sm text-foreground transition hover:bg-surface-secondary/75'
            >
                <Trans>Done</Trans>
            </button>
        </div>
    );
};

TypeaheadLookup.displayName = 'TypeaheadLookup';
export default TypeaheadLookup;
