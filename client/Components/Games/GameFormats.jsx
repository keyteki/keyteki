import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, RadioGroup } from '@heroui/react';
import classNames from 'classnames';

import { Constants } from '../../constants';
import Group from '../Site/Group';
import { RadioOption, tileClassName } from '../Site/RadioField';

const GameFormats = ({ formProps }) => {
    const { t } = useTranslation();
    const { values, errors, setFieldValue } = formProps;

    const formats = [
        { name: 'normal', label: t('Normal') },
        { name: 'unchained', label: t('Unchained') },
        { name: 'sealed', label: t('Sealed') },
        { name: 'reversal', label: t('Reversal') },
        { name: 'adaptive-bo1', label: t('Adaptive - Best of 1') },
        { name: 'alliance', label: t('Alliance') }
    ];

    const setAllExpansions = (selected) => {
        for (const expansion of Constants.SealedExpansions) {
            setFieldValue(expansion.sealedKey, selected);
        }
    };

    return (
        <>
            <Group title={t('Game mode')}>
                <RadioGroup
                    aria-label={t('Game mode')}
                    value={values.gameFormat}
                    onChange={(value) => setFieldValue('gameFormat', value)}
                    className='grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'
                >
                    {formats.map((format) => (
                        <RadioOption
                            key={format.name}
                            value={format.name}
                            className={tileClassName}
                        >
                            <span className='text-sm text-ink'>{format.label}</span>
                        </RadioOption>
                    ))}
                </RadioGroup>
                {errors.gameFormat && (
                    <p className='mt-2 text-sm text-danger'>{errors.gameFormat}</p>
                )}
            </Group>
            {values.gameFormat === 'sealed' && (
                <Group
                    title={t('Allowed sets')}
                    description={t('Select which sets can be used for sealed decks.')}
                    badge={
                        <div className='flex shrink-0 gap-1'>
                            <Button
                                size='sm'
                                variant='tertiary'
                                onPress={() => setAllExpansions(true)}
                            >
                                {t('Select all')}
                            </Button>
                            <Button
                                size='sm'
                                variant='tertiary'
                                onPress={() => setAllExpansions(false)}
                            >
                                {t('Clear all')}
                            </Button>
                        </div>
                    }
                >
                    <div className='flex flex-wrap gap-1.5'>
                        {Constants.SealedExpansions.map((expansion) => {
                            const isOn = !!values[expansion.sealedKey];

                            return (
                                <button
                                    key={expansion.sealedKey}
                                    type='button'
                                    aria-pressed={isOn}
                                    onClick={() => setFieldValue(expansion.sealedKey, !isOn)}
                                    className={classNames(
                                        'rounded-full border px-3 py-0.5 text-sm transition-colors duration-150',
                                        isOn
                                            ? 'border-gold-line bg-action-wash text-ink'
                                            : 'border-edge text-ink-faint hover:text-ink-dim'
                                    )}
                                >
                                    {t(expansion.name)}
                                </button>
                            );
                        })}
                    </div>
                </Group>
            )}
        </>
    );
};

export default GameFormats;
