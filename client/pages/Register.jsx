import React, { useEffect } from 'react';
import { Formik } from 'formik';
import * as yup from 'yup';
import { Button, toast } from '@heroui/react';

import AlertPanel from '../Components/Site/AlertPanel.jsx';
import Page from '../Components/Site/Page';
import Field from '../Components/Site/Field';
import Frame from '../Components/Site/Frame';
import Link from '../Components/Navigation/Link.jsx';
import { useRegisterAccountMutation } from '../redux/api';

import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

const Register = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [registerAccount, registerState] = useRegisterAccountMutation();
    const accountRegistered = registerState.isSuccess;

    useEffect(() => {
        if (!accountRegistered) {
            return;
        }

        toast.success(
            t('Your account was successfully registered.  You can now proceed to login.')
        );
        navigate('/login');
    }, [accountRegistered, navigate, t]);

    const errorBar = registerState.isError ? (
        <AlertPanel
            type='error'
            message={t(registerState.error?.data?.message || 'Registration failed')}
        />
    ) : null;
    const schema = yup.object({
        username: yup
            .string()
            .required(t('You must specify a username'))
            .min(3, t('Username must be at least 3 characters and no more than 15 characters long'))
            .max(
                15,
                t('Username must be at least 3 characters and no more than 15 characters long')
            )
            .matches(
                /^[A-Za-z0-9_-]+$/,
                t('Usernames must only use the characters a-z, 0-9, _ and -')
            ),
        email: yup
            .string()
            .required(t('You must specify an email address'))
            .matches(
                /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/,
                t('Please enter a valid email address')
            ),
        password: yup
            .string()
            .required(t('You must specify a password'))
            .min(6, t('Password must be at least 6 characters')),
        password1: yup
            .string()
            .required(t('You must confirm your password'))
            .oneOf([yup.ref('password'), null], t('The passwords you have entered do not match'))
    });
    const initialValues = { username: '', email: '', password: '', password1: '' };

    return (
        <Page size='narrow'>
            <Frame title={t('Register an account')}>
                {errorBar}
                <Trans i18nKey='register.disclosure'>
                    <p className='text-sm text-ink-dim'>
                        We require information from you in order to service your access to the site.
                        Please see the <Link href='/privacy'>privacy policy</Link> for details on
                        why we need this information and what we do with it. Please pay particular
                        attention to the section on avatars.
                    </p>
                </Trans>
                <Trans i18nKey='register.terms'>
                    <p className='text-sm text-ink-dim'>
                        By registering you agree to the <Link href='/terms'>terms of use</Link>.
                    </p>
                </Trans>
                <Formik
                    validationSchema={schema}
                    onSubmit={(values) =>
                        registerAccount({
                            username: values.username,
                            password: values.password,
                            email: values.email
                        })
                    }
                    initialValues={initialValues}
                >
                    {(formProps) => (
                        <form onSubmit={formProps.handleSubmit} className='flex flex-col gap-4'>
                            <Field
                                label={t('Username')}
                                autoComplete='username'
                                {...formProps.getFieldProps('username')}
                                isInvalid={
                                    !!(formProps.touched.username && formProps.errors.username)
                                }
                                errorMessage={formProps.errors.username}
                            />
                            <Field
                                label={t('Email Address')}
                                autoComplete='email'
                                {...formProps.getFieldProps('email')}
                                isInvalid={!!(formProps.touched.email && formProps.errors.email)}
                                errorMessage={formProps.errors.email}
                            />
                            <Field
                                label={t('Password')}
                                type='password'
                                autoComplete='new-password'
                                {...formProps.getFieldProps('password')}
                                isInvalid={
                                    !!(formProps.touched.password && formProps.errors.password)
                                }
                                errorMessage={formProps.errors.password}
                            />
                            <Field
                                label={t('Password (again)')}
                                type='password'
                                autoComplete='new-password'
                                {...formProps.getFieldProps('password1')}
                                isInvalid={
                                    !!(formProps.touched.password1 && formProps.errors.password1)
                                }
                                errorMessage={formProps.errors.password1}
                            />
                            <Button
                                className='w-full'
                                type='submit'
                                variant='primary'
                                isPending={registerState.isLoading}
                            >
                                {t('Register')}
                            </Button>
                        </form>
                    )}
                </Formik>
            </Frame>
        </Page>
    );
};

Register.displayName = 'Register';

export default Register;
