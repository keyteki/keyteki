import React from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import Gem from './Gem';

export const TurnSteps = [
    { phase: 'key', label: 'turn.forge' },
    { phase: 'house', label: 'turn.choose' },
    { phase: 'main', label: 'turn.main' },
    { phase: 'ready', label: 'turn.ready' },
    { phase: 'draw', label: 'turn.draw' }
];

const TurnTrack = ({ phase, className }) => {
    const { t } = useTranslation();

    return (
        <ol className={classNames('flex border-b border-gold-hair', className)}>
            {TurnSteps.map((step) => {
                const isCurrent = step.phase === phase;

                return (
                    <li
                        key={step.phase}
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
