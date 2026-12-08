import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, toast } from '@heroui/react';
import Field from '../Site/Field';
import SettingSwitch from '../Site/SettingSwitch';

const GameOptions = ({ formProps, gameLink }) => {
    const { t } = useTranslation();
    const { values, errors, touched, setFieldValue, getFieldProps } = formProps;

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(gameLink);
            toast.success(t('Game link copied'));
        } catch {
            toast.danger(t('Unable to copy game link'));
        }
    };

    const options = [
        {
            name: 'gamePrivate',
            label: t('Unlisted (link only)'),
            hint: t("Won't appear in Current Games."),
            extra: gameLink && (
                <Button size='sm' variant='tertiary' onPress={copyLink}>
                    {t('Copy link')}
                </Button>
            )
        },
        {
            name: 'useGameTimeLimit',
            label: t('Use a time limit (in minutes)'),
            extra: (
                <Field
                    label={t('Time Limit')}
                    className='w-32'
                    type='number'
                    endContent={<span className='text-sm text-ink-faint'>{t('min')}</span>}
                    {...getFieldProps('gameTimeLimit')}
                    isInvalid={!!(errors.gameTimeLimit && touched.gameTimeLimit)}
                    errorMessage={touched.gameTimeLimit ? errors.gameTimeLimit : undefined}
                />
            )
        },
        {
            name: 'allowBots',
            label: t('Allow bot opponents'),
            hint: t('AI bots can join this game.')
        },
        { name: 'allowSpectators', label: t('Allow spectators') },
        { name: 'showHand', label: t('Show hands to spectators') },
        { name: 'muteSpectators', label: t('Mute spectators') },
        { name: 'hideDeckLists', label: t('Hide deck lists') },
        {
            name: 'requirePassword',
            label: t('Require password'),
            extra: (
                <Field
                    label={t('Password')}
                    className='w-56'
                    type='password'
                    autoComplete='off'
                    data-1p-ignore='true'
                    data-lpignore='true'
                    data-bwignore='true'
                    data-form-type='other'
                    {...getFieldProps('password')}
                />
            )
        }
    ];

    return (
        <div className='grid grid-cols-1 gap-x-8 border-t border-gold-hair md:grid-cols-2'>
            {options.map((option) => (
                <div key={option.name} className='border-b border-gold-hair'>
                    <SettingSwitch
                        label={option.label}
                        hint={option.hint}
                        isSelected={values[option.name]}
                        onValueChange={(selected) => setFieldValue(option.name, selected)}
                        className='flex w-full items-stretch'
                    />
                    {option.extra && values[option.name] && (
                        <div className='flex flex-wrap items-start gap-3 px-0.5 pb-3'>
                            {option.extra}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
};

export default GameOptions;
