import React, { useEffect, useRef } from 'react';
import { toast } from '@heroui/react';
import { Formik } from 'formik';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useParams } from 'react-router-dom';
import * as yup from 'yup';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Notice from '../Components/Site/Notice';
import SaveBar from '../Components/Site/SaveBar';
import SectionRail from '../Components/Site/SectionRail';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import {
    getProfileSection,
    ProfileSections,
    sectionsWithFields
} from '../Components/Profile/ProfileSections';
import AccountSettings, { isEmailChanged } from '../Components/Profile/AccountSettings';
import IntegrationSettings from '../Components/Profile/IntegrationSettings';
import GameplaySettings from '../Components/Profile/GameplaySettings';
import AppearanceSettings from '../Components/Profile/AppearanceSettings';
import { useSaveProfileMutation, useVerifyAuthenticationMutation } from '../redux/api';
import { setAuthTokens } from '../redux/slices/authSlice';
import { normalizeHud } from '../hud';
import { toBase64 } from '../util.jsx';

const sectionComponents = {
    account: AccountSettings,
    integrations: IntegrationSettings,
    gameplay: GameplaySettings,
    appearance: AppearanceSettings
};

const MaxAvatarBytes = 100 * 1024;

const changedFields = (values, initialValues) =>
    Object.keys(values).filter(
        (field) => JSON.stringify(values[field]) !== JSON.stringify(initialValues[field])
    );

const initialValuesFor = (user) => {
    const settings = user.settings || {};
    const options = settings.optionSettings || {};

    return {
        username: user.username,
        email: user.email,
        emailUpdates: options.emailUpdates !== false,
        currentPassword: '',
        password: '',
        passwordAgain: '',
        avatar: undefined,
        challongeApiKey: user.challonge?.key || '',
        challongeApiSubdomain: user.challonge?.subdomain || '',
        orderForcedAbilities: !!options.orderForcedAbilities,
        confirmOneClick: !!options.confirmOneClick,
        useHalfSizedCards: !!options.useHalfSizedCards,
        showAccolades: options.showAccolades !== false,
        cardSize: settings.cardSize || 'normal',
        hud: normalizeHud(settings),
        background:
            settings.background === 'custom' && !settings.customBackgroundUrl
                ? 'Brobnar'
                : settings.background || 'Brobnar'
    };
};

const Profile = () => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const { section } = useParams();
    const user = useSelector((state) => state.account.user);
    const formRef = useRef();
    const [saveProfile, { isLoading: isSaving }] = useSaveProfileMutation();
    const [verifyAuthentication, verifyState] = useVerifyAuthenticationMutation();
    const isLoggedIn = !!user;
    const activeSection = getProfileSection(section);

    // The user in the store can be out of date (e.g. after unsubscribing from an email in another tab), so load the
    // account as it is now before building the form
    useEffect(() => {
        if (isLoggedIn) {
            verifyAuthentication();
        }
    }, [isLoggedIn, verifyAuthentication]);

    if (section && section !== activeSection.key) {
        return <Navigate to='/profile' replace />;
    }

    if (!user) {
        return (
            <Page>
                <Notice kind='error' isBoxed>
                    {t('You need to be logged in to view your profile')}
                </Notice>
            </Page>
        );
    }

    if (verifyState.isUninitialized || verifyState.isLoading) {
        return (
            <Page>
                <LoadingSpinner label={t('Loading...')} />
            </Page>
        );
    }

    const SectionComponent = sectionComponents[activeSection.key];

    const schema = yup.object({
        username: yup
            .string()
            .required(t('You must specify a username'))
            .min(3, t('Your username must be at least 3 characters long'))
            .max(15, t('Your username cannot be more than 15 charcters'))
            .matches(
                /^[A-Za-z0-9_-]+$/,
                t('Usernames must only use the characters a-z, 0-9, _ and -')
            ),
        email: yup
            .string()
            .email(t('Please enter a valid email address'))
            .required(t('You must specify an email address')),
        currentPassword: yup
            .string()
            .test(
                'currentPasswordRequired',
                t('You must enter your current password to change your email address or password'),
                function (value) {
                    const { email, password } = this.parent;

                    return !(password || isEmailChanged(email, user.email)) || !!value;
                }
            ),
        password: yup.string().min(6, t('Password must be at least 6 characters')),
        passwordAgain: yup
            .string()
            .oneOf([yup.ref('password'), null], t('The passwords you have entered do not match')),
        avatar: yup
            .mixed()
            .test(
                'fileSize',
                t('Image must be less than 100KB in size'),
                (value) => !value || value.size <= MaxAvatarBytes
            )
            .test(
                'fileType',
                t('Unsupported image format'),
                (value) =>
                    !value ||
                    ['image/jpg', 'image/jpeg', 'image/gif', 'image/png'].includes(value.type)
            )
    });

    const onSubmit = async (values, { resetForm }) => {
        const saved = formRef.current.initialValues;
        const settings = user.settings || {};

        try {
            const result = await saveProfile({
                username: user.username,
                details: {
                    username: values.username,
                    email: values.email,
                    password: values.password,
                    currentPassword: values.currentPassword,
                    avatar: values.avatar ? await toBase64(values.avatar) : null,
                    challonge: {
                        key: values.challongeApiKey,
                        subdomain: values.challongeApiSubdomain
                    },
                    settings: {
                        background: values.background,
                        cardSize: values.cardSize,
                        hud: values.hud,
                        optionSettings: {
                            ...settings.optionSettings,
                            orderForcedAbilities: values.orderForcedAbilities,
                            confirmOneClick: values.confirmOneClick,
                            useHalfSizedCards: values.useHalfSizedCards,
                            showAccolades: values.showAccolades,
                            // Only sent when changed here, so saving a page loaded before
                            // unsubscribing from an email doesn't turn emails back on
                            emailUpdates:
                                values.emailUpdates !== saved.emailUpdates
                                    ? values.emailUpdates
                                    : undefined
                        }
                    }
                }
            }).unwrap();

            // Changing password or username replaces every session, including this one
            if (result.token && result.refreshToken) {
                dispatch(
                    setAuthTokens({
                        token: result.token,
                        refreshToken: result.refreshToken,
                        user: result.user
                    })
                );
            }

            toast.success(
                t(
                    'Profile saved successfully.  Please note settings changed here may only apply at the start of your next game.'
                )
            );
            resetForm({ values: initialValuesFor(result.user) });
        } catch (err) {
            toast.danger(
                err?.data?.message ||
                    t('An error occurred saving your profile. Please try again later.')
            );
        }
    };

    return (
        <Page>
            <Formik
                innerRef={formRef}
                initialValues={initialValuesFor(user)}
                validationSchema={schema}
                onSubmit={onSubmit}
            >
                {(formProps) => {
                    const dirtySections = sectionsWithFields(
                        changedFields(formProps.values, formProps.initialValues)
                    );
                    const errorSections =
                        formProps.submitCount > 0 || formProps.errors.avatar
                            ? sectionsWithFields(Object.keys(formProps.errors))
                            : [];

                    let status;
                    let tone = 'quiet';
                    if (errorSections.length > 0) {
                        status = t('Check the highlighted fields in {{sections}}', {
                            sections: ProfileSections.filter((s) => errorSections.includes(s.key))
                                .map((s) => t(s.label))
                                .join(', ')
                        });
                        tone = 'danger';
                    } else if (formProps.dirty) {
                        tone = 'warning';
                    }

                    const items = ProfileSections.map((s) => ({
                        key: s.key,
                        label: t(s.label),
                        path: `/profile/${s.key}`,
                        mark: errorSections.includes(s.key)
                            ? t('Has errors')
                            : dirtySections.includes(s.key)
                              ? t('Unsaved changes')
                              : undefined
                    }));

                    return (
                        <form onSubmit={formProps.handleSubmit} noValidate>
                            <SectionRail
                                label={t('Profile sections')}
                                items={items}
                                current={activeSection.key}
                            />
                            <Frame
                                title={t(activeSection.label)}
                                description={t(activeSection.description)}
                                className='mt-4'
                                footer={
                                    <SaveBar
                                        status={status}
                                        tone={tone}
                                        isDirty={formProps.dirty}
                                        isSaving={isSaving}
                                        onDiscard={() => formProps.resetForm()}
                                    />
                                }
                            >
                                <SectionComponent user={user} formProps={formProps} />
                            </Frame>
                        </form>
                    );
                }}
            </Formik>
        </Page>
    );
};

export default Profile;
