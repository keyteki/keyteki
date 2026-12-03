import React, { useRef, useState, useSyncExternalStore } from 'react';
import { toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import Group from '../Site/Group';
import PendingButton from '../Site/PendingButton';
import RadioField, { RadioOption, tileClassName } from '../Site/RadioField';
import SettingSwitch from '../Site/SettingSwitch';
import SettingReveal from './SettingReveal';
import {
    AcceptedImageFiles,
    BackgroundError,
    MaxBackgroundBytes,
    prepareBackground
} from './prepareBackground';
import { BuiltInBackgrounds, DefaultBackground } from '../../backgrounds';
import { Constants } from '../../constants';
import { useRemoveBackgroundMutation, useUploadBackgroundMutation } from '../../redux/api';
import { getThemePreference, setThemePreference, subscribeToTheme } from '../../theme';
import {
    InterfaceSizes,
    setAnimations,
    setInterfaceSize,
    setOverlays,
    useAnimations,
    useInterfaceSize,
    useOverlays
} from '../../hud';
import { useBrowserReducedMotion } from '../../motion';

const CardSizes = [
    { name: 'small', label: 'small', width: 'w-6' },
    { name: 'normal', label: 'normal', width: 'w-10' },
    { name: 'large', label: 'large', width: 'w-14' },
    { name: 'x-large', label: 'extra-large', width: 'w-20' }
];

const previewClassName = 'mb-1 aspect-video w-full rounded-sm border border-edge object-cover';

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const AppearanceSettings = ({ user, formProps }) => {
    const { t } = useTranslation();
    const { values, setFieldValue } = formProps;
    const theme = useSyncExternalStore(subscribeToTheme, getThemePreference);
    const interfaceSize = useInterfaceSize();
    const animations = useAnimations();
    const overlays = useOverlays();
    const reducedMotion = useBrowserReducedMotion();
    const fileInput = useRef();
    const [isPreparing, setIsPreparing] = useState(false);
    const [uploadBackground, { isLoading: isUploading }] = useUploadBackgroundMutation();
    const [removeBackground, { isLoading: isRemoving }] = useRemoveBackgroundMutation();
    const customBackgroundUrl = user.settings?.customBackgroundUrl;
    const isUploadBusy = isPreparing || isUploading;
    const isBusy = isUploadBusy || isRemoving;

    const uploadErrorMessage = (err) => {
        if (err instanceof BackgroundError) {
            return t(err.message);
        }

        if (err?.status === 413) {
            return t('That image is too large. Backgrounds can be up to {{size}}MB.', {
                size: MaxBackgroundBytes / 1024 / 1024
            });
        }

        return (
            err?.data?.message ||
            t('An error occurred uploading your background. Please try again later.')
        );
    };

    const chooseFile = () => fileInput.current?.click();

    const onFileChosen = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) {
            return;
        }

        // Replacing the image while another background is chosen keeps that choice
        const selectCustom = !customBackgroundUrl || values.background === 'custom';

        setIsPreparing(true);
        try {
            const image = await prepareBackground(file);
            await uploadBackground({ username: user.username, image }).unwrap();
            if (selectCustom) {
                setFieldValue('background', 'custom');
            }

            if (user.settings?.background === 'custom') {
                toast.success(t('Background updated'));
            } else if (selectCustom) {
                toast.success(t('Background uploaded. Save your changes to use it.'));
            } else {
                toast.success(t('Background replaced. Choose Custom and save to use it.'));
            }
        } catch (err) {
            toast.danger(uploadErrorMessage(err));
        } finally {
            setIsPreparing(false);
        }
    };

    const onRemove = async () => {
        try {
            await removeBackground(user.username).unwrap();

            const background =
                values.background === 'custom' ? DefaultBackground : values.background;
            if (formProps.initialValues.background === 'custom') {
                // The server also moved the saved choice off the removed image, so move the form's
                // saved value with it, keeping any other unsaved edits
                formProps.resetForm({
                    values: { ...formProps.initialValues, background: DefaultBackground },
                    touched: formProps.touched,
                    errors: formProps.errors,
                    submitCount: formProps.submitCount
                });
                formProps.setValues({ ...values, background });
            } else if (background !== values.background) {
                setFieldValue('background', background);
            }
            toast.success(t('Background removed'));
        } catch (err) {
            toast.danger(
                err?.data?.message ||
                    t('An error occurred removing your background. Please try again later.')
            );
        }
    };

    return (
        <>
            <Group title={t('Theme')} description={t('Changes straight away, on this device.')}>
                <RadioField
                    aria-label={t('Theme')}
                    orientation='horizontal'
                    value={theme}
                    onChange={setThemePreference}
                    options={[
                        { value: 'dark', label: t('Dark') },
                        { value: 'light', label: t('Light') },
                        { value: 'system', label: t('Match my device') }
                    ]}
                />
            </Group>
            <Group
                title={t('Interface size')}
                description={t(
                    'The prompt, player bars and chat on the game board. Changes straight away, on this device.'
                )}
            >
                <RadioField
                    aria-label={t('Interface size')}
                    orientation='horizontal'
                    value={interfaceSize}
                    onChange={setInterfaceSize}
                    options={Object.keys(InterfaceSizes).map((size) => ({
                        value: size,
                        label: capitalise(t(size))
                    }))}
                />
            </Group>
            <Group title={t('Animation')}>
                <SettingSwitch
                    label={t('Animate the game board')}
                    hint={
                        reducedMotion
                            ? t('Your device asks for reduced motion, so the board stays still.')
                            : t(
                                  'Cards move between places instead of jumping. Changes straight away, on this device.'
                              )
                    }
                    isSelected={animations && !reducedMotion}
                    isDisabled={reducedMotion}
                    onValueChange={setAnimations}
                />
                <SettingSwitch
                    label={t('Show the start and end of a game')}
                    hint={t(
                        'The players over the board as a game begins, and the result when it ends. Changes straight away, on this device.'
                    )}
                    isSelected={overlays}
                    onValueChange={setOverlays}
                />
            </Group>
            <Group title={t('Cards')} className='flex flex-col gap-3'>
                <RadioField
                    aria-label={t('Card Image Size')}
                    value={values.cardSize}
                    onChange={(value) => setFieldValue('cardSize', value)}
                    optionsClassName='grid grid-cols-2 gap-2 sm:grid-cols-4'
                >
                    {CardSizes.map((size) => (
                        <RadioOption
                            key={size.name}
                            value={size.name}
                            className={tileClassName}
                            contentClassName='w-full items-start'
                        >
                            <span className='flex min-w-0 flex-1 flex-col gap-1'>
                                <span className='flex h-32 items-end justify-center rounded-sm bg-well pb-2'>
                                    <img
                                        src={Constants.DefaultCard}
                                        alt=''
                                        className={`${size.width} aspect-5/7 h-auto rounded-sm object-cover shadow-md`}
                                    />
                                </span>
                                {capitalise(t(size.label))}
                            </span>
                        </RadioOption>
                    ))}
                </RadioField>
                <div>
                    <SettingSwitch
                        label={t('Use half sized card images')}
                        hint={t('Smaller, cropped card images on the board, to fit more cards in.')}
                        isSelected={values.useHalfSizedCards}
                        onValueChange={(isSelected) =>
                            setFieldValue('useHalfSizedCards', isSelected)
                        }
                    />
                    <SettingSwitch
                        label={t('Show deck accolades')}
                        hint={t(
                            'Accolades from the Master Vault on deck pages and identity cards.'
                        )}
                        isSelected={values.showAccolades}
                        onValueChange={(isSelected) => setFieldValue('showAccolades', isSelected)}
                    />
                </div>
            </Group>
            <Group
                title={t('Game board background')}
                description={t(
                    'You can also upload your own image to play on. Large images are resized to fit the screen.'
                )}
            >
                <RadioField
                    aria-label={t('Game board background')}
                    value={values.background}
                    onChange={(value) => setFieldValue('background', value)}
                    optionsClassName='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4'
                >
                    {BuiltInBackgrounds.map((background) => (
                        <RadioOption
                            key={background.name}
                            value={background.name}
                            className={tileClassName}
                            contentClassName='w-full items-start'
                        >
                            <span className='flex min-w-0 flex-1 flex-col'>
                                <img
                                    src={background.imageUrl}
                                    alt=''
                                    loading='lazy'
                                    className={previewClassName}
                                />
                                {capitalise(t(background.label))}
                            </span>
                        </RadioOption>
                    ))}
                    {customBackgroundUrl ? (
                        <RadioOption
                            value='custom'
                            className={tileClassName}
                            contentClassName='w-full items-start'
                        >
                            <span className='flex min-w-0 flex-1 flex-col'>
                                <img
                                    src={customBackgroundUrl}
                                    alt=''
                                    className={previewClassName}
                                />
                                {t('Custom')}
                            </span>
                        </RadioOption>
                    ) : (
                        <button
                            type='button'
                            disabled={isBusy}
                            onClick={chooseFile}
                            className='flex flex-col gap-1 rounded-sm border border-dashed border-gold-line p-2 text-left hover:bg-quiet disabled:opacity-50'
                        >
                            <span className='flex aspect-video w-full items-center justify-center rounded-sm bg-well px-2 text-center text-sm text-ink-dim'>
                                {isUploadBusy ? t('Uploading...') : t('Upload an image')}
                            </span>
                            {t('Custom')}
                        </button>
                    )}
                </RadioField>
                <SettingReveal show={!!customBackgroundUrl}>
                    <div className='flex flex-wrap gap-2 pt-3'>
                        <PendingButton
                            size='sm'
                            variant='tertiary'
                            isPending={isUploadBusy}
                            isDisabled={isBusy}
                            onPress={chooseFile}
                        >
                            {t('Replace image')}
                        </PendingButton>
                        <PendingButton
                            size='sm'
                            variant='danger-soft'
                            isPending={isRemoving}
                            isDisabled={isBusy}
                            onPress={onRemove}
                        >
                            {t('Remove image')}
                        </PendingButton>
                    </div>
                </SettingReveal>
                <input
                    ref={fileInput}
                    type='file'
                    accept={AcceptedImageFiles}
                    hidden
                    onChange={onFileChosen}
                />
            </Group>
        </>
    );
};

export default AppearanceSettings;
