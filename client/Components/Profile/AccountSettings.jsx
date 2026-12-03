import React, { useEffect, useRef, useState } from 'react';
import { Button, toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import Dialog from '../Site/Dialog';
import Field from '../Site/Field';
import Group from '../Site/Group';
import PendingButton from '../Site/PendingButton';
import SettingSwitch from '../Site/SettingSwitch';
import UserAvatar from '../Site/UserAvatar';
import SettingReveal from './SettingReveal';
import { useDeleteAccountMutation } from '../../redux/api';
import { authActions } from '../../redux/slices/authSlice';

export const isEmailChanged = (email, currentEmail) =>
    (email || '').trim().toLowerCase() !== (currentEmail || '').trim().toLowerCase();

const DeleteAccountDialog = ({ user, isOpen, onOpenChange }) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [password, setPassword] = useState('');
    const [deleteAccount, { isLoading }] = useDeleteAccountMutation();

    const onDelete = async () => {
        try {
            await deleteAccount({ username: user.username, password }).unwrap();
            dispatch(authActions.clearAuthTokens());
            onOpenChange(false);
            toast.success(t('Your account has been deleted.'));
            navigate('/login');
        } catch (err) {
            toast.danger(err?.data?.message || t('Failed to delete account.'));
        }
    };

    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={(open) => {
                setPassword('');
                onOpenChange(open);
            }}
            title={t('Delete your account?')}
            size='sm'
            footer={({ close }) => (
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={close}>
                        {t('Cancel')}
                    </Button>
                    <PendingButton
                        variant='danger'
                        isPending={isLoading}
                        isDisabled={!password}
                        onPress={onDelete}
                    >
                        {t('Delete account')}
                    </PendingButton>
                </div>
            )}
        >
            <div className='flex flex-col gap-4'>
                <p className='text-ink-dim'>
                    {t(
                        'This removes your name, email address and avatar for good. Enter your password to confirm.'
                    )}
                </p>
                <Field
                    type='password'
                    label={t('Password')}
                    autoComplete='current-password'
                    autoFocus
                    value={password}
                    onValueChange={setPassword}
                />
            </div>
        </Dialog>
    );
};

const AccountSettings = ({ user, formProps }) => {
    const { t } = useTranslation();
    const { values, errors, touched, getFieldProps, setFieldValue, setFieldTouched } = formProps;
    const fileInput = useRef();
    const [avatarPreview, setAvatarPreview] = useState();
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const fieldError = (name) => (touched[name] && errors[name]) || undefined;
    const needsCurrentPassword = !!values.password || isEmailChanged(values.email, user.email);

    useEffect(() => {
        if (!values.avatar) {
            setAvatarPreview(undefined);
            return undefined;
        }

        const url = URL.createObjectURL(values.avatar);
        setAvatarPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [values.avatar]);

    const field = (name, props) => ({
        ...getFieldProps(name),
        isInvalid: !!fieldError(name),
        errorMessage: fieldError(name),
        ...props
    });

    return (
        <>
            <Group title={t('Name and email')}>
                <div className='flex flex-col gap-4'>
                    <div className='grid gap-4 sm:grid-cols-2'>
                        <Field
                            {...field('username', {
                                label: t('Username'),
                                autoComplete: 'username'
                            })}
                        />
                        <Field
                            {...field('email', {
                                type: 'email',
                                label: t('Email address'),
                                autoComplete: 'email'
                            })}
                        />
                    </div>
                    <div>
                        <SettingSwitch
                            label={t('Email me occasional updates')}
                            hint={t("Such as my yearly Archon's Chronicle.")}
                            isSelected={values.emailUpdates}
                            onValueChange={(isSelected) =>
                                setFieldValue('emailUpdates', isSelected)
                            }
                        />
                    </div>
                </div>
            </Group>
            <Group
                title={t('Change password')}
                description={t('Leave these blank to keep your current password.')}
            >
                <div className='grid gap-4 sm:grid-cols-2'>
                    <Field
                        {...field('password', {
                            type: 'password',
                            label: t('New password'),
                            autoComplete: 'new-password'
                        })}
                    />
                    <Field
                        {...field('passwordAgain', {
                            type: 'password',
                            label: t('New password (again)'),
                            autoComplete: 'new-password'
                        })}
                    />
                </div>
                <SettingReveal show={needsCurrentPassword}>
                    <div className='pt-4'>
                        <Field
                            {...field('currentPassword', {
                                type: 'password',
                                label: t('Current password'),
                                description: t(
                                    'Enter your current password to save a new email address or password.'
                                ),
                                autoComplete: 'current-password',
                                className: 'sm:max-w-sm'
                            })}
                        />
                    </div>
                </SettingReveal>
            </Group>
            <Group
                title={t('Avatar')}
                description={t('A PNG, JPEG or GIF of up to 100KB. It is shown at 24 pixels.')}
            >
                <div className='flex flex-wrap items-center gap-3 border-y border-gold-hair px-0.5 py-3'>
                    {avatarPreview && !errors.avatar ? (
                        <img src={avatarPreview} alt='' className='h-10 w-10 rounded-full' />
                    ) : (
                        <UserAvatar username={user.username} avatar={user.avatar} />
                    )}
                    <span className='min-w-48 flex-1 text-sm text-ink-faint'>
                        {errors.avatar ? (
                            <span className='text-danger'>{errors.avatar}</span>
                        ) : values.avatar ? (
                            t('Save your changes to use this avatar.')
                        ) : (
                            t('Choose an image to replace your avatar.')
                        )}
                    </span>
                    <Button size='sm' variant='tertiary' onPress={() => fileInput.current?.click()}>
                        {t('Change avatar')}
                    </Button>
                </div>
                <input
                    ref={fileInput}
                    type='file'
                    accept='image/png,image/jpeg,image/gif'
                    hidden
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) {
                            setFieldValue('avatar', file);
                            setFieldTouched('avatar', true, false);
                        }
                    }}
                />
            </Group>
            <Group
                title={t('Delete account')}
                description={t('Deletes your name, email address and avatar for good.')}
            >
                <div>
                    <Button variant='danger-soft' onPress={() => setIsDeleteOpen(true)}>
                        {t('Delete account')}
                    </Button>
                </div>
            </Group>
            <DeleteAccountDialog user={user} isOpen={isDeleteOpen} onOpenChange={setIsDeleteOpen} />
        </>
    );
};

export default AccountSettings;
