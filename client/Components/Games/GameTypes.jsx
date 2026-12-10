import React from 'react';
import { useTranslation } from 'react-i18next';
import { RadioGroup } from '@heroui/react';

import Group from '../Site/Group';
import { RadioOption, tileClassName } from '../Site/RadioField';
import { GameTypeDiamond } from './GameList';

export const gameTypeDescriptions = {
    beginner:
        'Playing in this category usually means you are unfamiliar with the interface, and may take a long time to play your turns. Basic game rule mistakes should be expected.',
    casual: "This category assumes you are familiar with the interface and game to a basic level. Games should be informal and laid back. Take-backs and the like would be expected to be permitted. Like you're playing a friend. Bathroom breaks and distractions are to be expected.",
    competitive:
        'A reasonable standard of play is to be expected, in a tournament like setting. Prompt play with no excessive afking or rule errors.'
};

const GameTypes = ({ formProps }) => {
    const { t } = useTranslation();
    const { values, setFieldValue } = formProps;

    const types = [
        { name: 'beginner', label: t('Beginner') },
        { name: 'casual', label: t('Casual') },
        { name: 'competitive', label: t('Competitive') }
    ];

    return (
        <Group title={t('Type')}>
            <RadioGroup
                aria-label={t('Type')}
                value={values.gameType}
                onChange={(value) => setFieldValue('gameType', value)}
                className='grid grid-cols-1 gap-2 sm:grid-cols-3'
            >
                {types.map((type) => (
                    <RadioOption key={type.name} value={type.name} className={tileClassName}>
                        <span className='inline-flex items-center gap-2 text-sm text-ink'>
                            <GameTypeDiamond gameType={type.name} />
                            {type.label}
                        </span>
                    </RadioOption>
                ))}
            </RadioGroup>
            {gameTypeDescriptions[values.gameType] && (
                <p className='mt-2 text-sm text-ink-faint'>
                    {t(gameTypeDescriptions[values.gameType])}
                </p>
            )}
        </Group>
    );
};

export default GameTypes;
