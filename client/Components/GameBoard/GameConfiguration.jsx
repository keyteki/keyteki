import React from 'react';
import { useTranslation } from 'react-i18next';

import Group from '../Site/Group';
import SettingSwitch from '../Site/SettingSwitch';

const GameConfiguration = ({ values, onChange }) => {
    const { t } = useTranslation();
    const toggle = (name) => (isSelected) => onChange({ [name]: isSelected });

    return (
        <div className='flex flex-col gap-7 pb-4'>
            <Group title={t('Prompts')} description={t('Choices the game can make for you.')}>
                <SettingSwitch
                    label={t('Prompt to order simultaneous abilities')}
                    hint={t(
                        'Choose the order of abilities and discards that happen together, and pick a target even when only one card can be chosen.'
                    )}
                    isSelected={values.orderForcedAbilities}
                    onValueChange={toggle('orderForcedAbilities')}
                />
                <SettingSwitch
                    label={t('Show a prompt when initiating 1-click abilities')}
                    hint={t(
                        'When you click a card that can only do one thing, ask before doing it.'
                    )}
                    isSelected={values.confirmOneClick}
                    onValueChange={toggle('confirmOneClick')}
                />
            </Group>
            <Group title={t('Cards')}>
                <SettingSwitch
                    label={t('Use half sized card images')}
                    hint={t('Smaller, cropped card images on the board, to fit more cards in.')}
                    isSelected={values.useHalfSizedCards}
                    onValueChange={toggle('useHalfSizedCards')}
                />
            </Group>
        </div>
    );
};

GameConfiguration.displayName = 'GameConfiguration';

export default GameConfiguration;
