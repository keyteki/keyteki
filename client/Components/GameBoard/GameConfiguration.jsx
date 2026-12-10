import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';

import Icon from '../Icon';
import Group from '../Site/Group';
import SettingSwitch from '../Site/SettingSwitch';

const GameConfiguration = ({ values, onChange }) => {
    const { t } = useTranslation();
    const toggle = (name) => (isSelected) => onChange({ [name]: isSelected });

    return (
        <div className='flex flex-col gap-7 pb-4'>
            <p className='text-sm text-ink-dim'>
                {t('These change this game only. Your defaults are in your profile.')}
            </p>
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
            <Group
                title={t('Sizes')}
                description={t(
                    'Card and interface sizes are set in your profile, and apply to every game.'
                )}
            >
                <a
                    href='/profile/appearance'
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center gap-1.5 text-sm text-gold underline-offset-2 hover:underline'
                >
                    {t('Change sizes in Appearance settings')}
                    <Icon icon={faArrowUpRightFromSquare} className='text-xs' />
                </a>
            </Group>
        </div>
    );
};

GameConfiguration.displayName = 'GameConfiguration';

export default GameConfiguration;
