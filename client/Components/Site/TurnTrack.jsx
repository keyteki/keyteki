import React from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import Gem from './Gem';

// Ready and draw pass in a moment, so they share one step
export const TurnSteps = [
    { phases: ['key'], label: 'turn.forge' },
    { phases: ['house'], label: 'turn.choose' },
    { phases: ['main'], label: 'turn.main' },
    { phases: ['ready', 'draw'], label: 'turn.end' }
];

const TurnTrack = ({ phase, className }) => {
    const { t } = useTranslation();

    return (
        <ol className={classNames('flex border-b border-gold-hair', className)}>
            {TurnSteps.map((step) => {
                const isCurrent = step.phases.includes(phase);

                return (
                    <li
                        key={step.label}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={classNames(
                            'relative flex-1 pb-2 pt-1.5 text-center font-display font-semibold text-sm',
                            isCurrent ? 'text-ink' : 'text-ink-faint'
                        )}
                    >
                        {t(step.label)}
                        {isCurrent && (
                            <Gem size={10} className='absolute -bottom-1.25 left-1/2 -ml-1.25' />
                        )}
                    </li>
                );
            })}
        </ol>
    );
};

export default TurnTrack;
