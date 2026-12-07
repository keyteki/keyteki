import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button, Spinner, toast } from '@heroui/react';
import classNames from 'classnames';
import moment from 'moment';

import Field from '../Site/Field';
import Group from '../Site/Group';
import PendingButton from '../Site/PendingButton';
import BannerSlide from './BannerSlide';
import { prepareBannerImage } from './prepareBannerImage';
import {
    BannerHeight,
    BannerWidth,
    MaxBannerTitleLength,
    MaxBannerUrlLength,
    bannerImageUrl,
    endOfDay,
    startOfDay,
    toDateInput
} from './banners';
import { AcceptedImageFiles } from '../../imageEncoding';
import {
    bannersChanged,
    useAddBannerMutation,
    useDeleteBannerMutation,
    useSaveBannerMutation,
    useUploadBannerImageMutation
} from '../../redux/api';

const errorMessage = (err, fallback) => {
    if (err?.status === 413) {
        return 'That image is too large';
    }

    return err?.data?.message || err?.message || fallback;
};

const initialFields = (banner) => {
    if (!banner) {
        return {
            title: '',
            linkUrl: '',
            eventDate: '',
            showFrom: toDateInput(new Date()),
            showUntil: ''
        };
    }

    return {
        title: banner.title,
        linkUrl: banner.linkUrl || '',
        eventDate: banner.eventDate || '',
        showFrom: toDateInput(banner.showFrom),
        // ShowUntil is the start of the day after the last day shown
        showUntil: toDateInput(new Date(new Date(banner.showUntil).getTime() - 1))
    };
};

const BannerEditor = ({ banner, onDone }) => {
    const [fields, setFields] = useState(() => initialFields(banner));
    const [pendingImage, setPendingImage] = useState();
    const [isPreparing, setIsPreparing] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    // Kept once a new banner is created, so retrying a failed image upload doesn't add it again
    const [savedId, setSavedId] = useState(banner?.id);
    const fileInput = useRef();
    const dispatch = useDispatch();

    const [addBanner, { isLoading: isAdding }] = useAddBannerMutation();
    const [saveBanner, { isLoading: isSaving }] = useSaveBannerMutation();
    const [uploadImage, { isLoading: isUploading }] = useUploadBannerImageMutation();
    const [deleteBanner, { isLoading: isDeleting }] = useDeleteBannerMutation();
    const isSubmitting = isAdding || isSaving || isUploading || isDeleting;
    const isBusy = isPreparing || isSubmitting;

    const pendingImageUrl = useMemo(
        () => pendingImage && URL.createObjectURL(pendingImage),
        [pendingImage]
    );
    useEffect(
        () => () => pendingImageUrl && URL.revokeObjectURL(pendingImageUrl),
        [pendingImageUrl]
    );

    const imageUrl = pendingImageUrl || (banner?.image ? bannerImageUrl(banner.image) : undefined);

    const setField = (name) => (value) => setFields((current) => ({ ...current, [name]: value }));

    const onEventDateChange = (value) =>
        setFields((current) => ({
            ...current,
            eventDate: value,
            showUntil:
                value && (!current.showUntil || current.showUntil === current.eventDate)
                    ? value
                    : current.showUntil
        }));

    const validationError = useMemo(() => {
        if (!imageUrl) {
            return 'Add an image';
        }

        if (!fields.title.trim()) {
            return 'Enter a description of the image';
        }

        if (!fields.showFrom || !fields.showUntil) {
            return 'Choose when the banner starts and stops showing';
        }

        if (moment(fields.showUntil).isBefore(fields.showFrom)) {
            return 'The banner must stop showing on or after the day it starts';
        }

        return undefined;
    }, [fields, imageUrl]);

    const prepareFile = async (file) => {
        if (!file) {
            return;
        }

        setIsPreparing(true);
        try {
            const { image, upscaled } = await prepareBannerImage(file);
            setPendingImage(image);
            if (upscaled) {
                toast.warning(
                    `That image is smaller than ${BannerWidth} by ${BannerHeight} pixels, so it may look blurry`
                );
            }
        } catch (err) {
            toast.danger(err.message);
        } finally {
            setIsPreparing(false);
        }
    };

    const saveBannerAndImage = async () => {
        const body = {
            title: fields.title.trim(),
            linkUrl: fields.linkUrl.trim() || null,
            eventDate: fields.eventDate || null,
            showFrom: startOfDay(fields.showFrom),
            showUntil: endOfDay(fields.showUntil)
        };

        const isNew = !savedId;
        let saved;
        try {
            const response = savedId
                ? await saveBanner({ id: savedId, banner: body }).unwrap()
                : await addBanner(body).unwrap();
            saved = response.banner;
            setSavedId(saved.id);
        } catch (err) {
            toast.danger(errorMessage(err, 'An error occurred saving the banner'));
            return false;
        }

        if (pendingImage) {
            try {
                await uploadImage({ id: saved.id, image: pendingImage }).unwrap();
            } catch (err) {
                const removed =
                    isNew &&
                    (await deleteBanner(saved.id)
                        .unwrap()
                        .then(
                            () => true,
                            () => false
                        ));
                if (removed) {
                    setSavedId(undefined);
                    toast.danger(errorMessage(err, 'The banner image could not be uploaded'));
                    return false;
                }

                toast.danger(
                    errorMessage(err, 'The banner was saved, but its image could not be uploaded')
                );
                return false;
            }
        }

        return true;
    };

    const onSave = async () => {
        const saved = await saveBannerAndImage();
        dispatch(bannersChanged());

        if (saved) {
            toast.success('Banner saved. The lobby can take up to a minute to show changes.');
            onDone();
        }
    };

    return (
        <Group
            title={savedId ? 'Edit banner' : 'New banner'}
            description={`Images are cropped from the centre to ${BannerWidth} by ${BannerHeight} pixels. Days run midnight to midnight UTC.`}
        >
            <form
                className='flex flex-col gap-5 border border-gold-line bg-well px-4 py-4 sm:px-5'
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!validationError && !isBusy) {
                        onSave();
                    }
                }}
            >
                <input
                    ref={fileInput}
                    type='file'
                    accept={AcceptedImageFiles}
                    hidden
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        prepareFile(file);
                    }}
                />
                <div
                    onDragOver={(event) => {
                        event.preventDefault();
                        setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(event) => {
                        event.preventDefault();
                        setIsDragging(false);
                        prepareFile(event.dataTransfer.files?.[0]);
                    }}
                    className={classNames(
                        'flex flex-col gap-2',
                        isDragging && 'outline-2 outline-offset-4 outline-gold'
                    )}
                >
                    {imageUrl ? (
                        <>
                            <BannerSlide banner={{ title: fields.title }} imageUrl={imageUrl} />
                            <div className='flex flex-wrap items-center justify-center gap-2 text-sm text-ink-faint'>
                                <span>How it will look in the lobby.</span>
                                <PendingButton
                                    size='sm'
                                    variant='tertiary'
                                    isPending={isPreparing}
                                    isDisabled={isBusy}
                                    onPress={() => fileInput.current?.click()}
                                >
                                    Replace image
                                </PendingButton>
                            </div>
                        </>
                    ) : (
                        <button
                            type='button'
                            disabled={isBusy}
                            onClick={() => fileInput.current?.click()}
                            className='flex aspect-6/1 min-h-24 w-full flex-col items-center justify-center gap-1 border border-dashed border-gold-line text-ink-dim transition-colors hover:border-gold hover:text-ink'
                        >
                            {isPreparing ? (
                                <Spinner color='current' size='sm' />
                            ) : (
                                <>
                                    <span className='text-sm'>
                                        Choose an image or drop one here
                                    </span>
                                    <span className='text-xs text-ink-faint'>
                                        {BannerWidth} by {BannerHeight} pixels or larger
                                    </span>
                                </>
                            )}
                        </button>
                    )}
                </div>
                <div className='grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2'>
                    <Field
                        label='Description'
                        description='Read out by screen readers in place of the image'
                        maxLength={MaxBannerTitleLength}
                        value={fields.title}
                        onValueChange={setField('title')}
                        isRequired
                    />
                    <Field
                        label='Link'
                        type='url'
                        placeholder='https://'
                        description='Such as the sign-up page. Opens in a new tab. Leave empty for none.'
                        maxLength={MaxBannerUrlLength}
                        value={fields.linkUrl}
                        onValueChange={setField('linkUrl')}
                    />
                    <Field
                        label='Event date'
                        type='date'
                        description='Banners show soonest event first'
                        value={fields.eventDate}
                        onValueChange={onEventDateChange}
                    />
                    <div className='hidden md:block' />
                    <Field
                        label='First day shown'
                        type='date'
                        value={fields.showFrom}
                        onValueChange={setField('showFrom')}
                        isRequired
                    />
                    <Field
                        label='Last day shown'
                        type='date'
                        description='Follows the event date until you change it'
                        value={fields.showUntil}
                        onValueChange={setField('showUntil')}
                        isRequired
                    />
                </div>
                <div className='flex flex-wrap items-center justify-end gap-2 border-t border-gold-hair pt-4'>
                    {validationError && (
                        <span className='w-full text-sm text-ink-faint sm:me-auto sm:w-auto'>
                            {validationError}
                        </span>
                    )}
                    <Button variant='tertiary' isDisabled={isBusy} onPress={onDone}>
                        Cancel
                    </Button>
                    <PendingButton
                        type='submit'
                        variant='primary'
                        isDisabled={!!validationError || isPreparing}
                        isPending={isSubmitting}
                    >
                        {savedId ? 'Save changes' : 'Add banner'}
                    </PendingButton>
                </div>
            </form>
        </Group>
    );
};

export default BannerEditor;
