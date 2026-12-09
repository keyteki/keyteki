import React, { useEffect } from 'react';
import PropTypes from 'prop-types';
import { Formik } from 'formik';
import * as yup from 'yup';
import { Button, toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import AlertPanel from '../Components/Site/AlertPanel';
import Field from '../Components/Site/Field';
import Frame from '../Components/Site/Frame';
import Page from '../Components/Site/Page';

import { useResetPasswordMutation } from '../redux/api';

const ResetPassword = ({ id, token }) => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [resetPassword, resetState] = useResetPasswordMutation();
    const accountPasswordReset = resetState.isSuccess;

    useEffect(() => {
        if (!accountPasswordReset) {
            return;
        }

        toast.success(t('Your password has been changed.'));
        navigate('/login');
    }, [accountPasswordReset, navigate, t]);

    if (!id || !token) {
        return (
            <Page size='narrow'>
                <AlertPanel
                    type='error'
                    message={t(
                        'This page is not intended to be viewed directly.  Please click on the link in your email to reset your password'
                    )}
                />
            </Page>
        );
    }

    const schema = yup.object({
        password: yup
            .string()
            .required(t('You must specify a password'))
            .min(6, t('Password must be at least 6 characters')),
        password1: yup
            .string()
            .required(t('You must confirm your password'))
            .oneOf([yup.ref('password'), null], t('The passwords you have entered do not match'))
    });

    return (
        <Page size='narrow'>
            <Frame title={t('Reset password')}>
                {resetState.isError && (
                    <AlertPanel
                        type='error'
                        message={t(resetState.error?.data?.message || 'Unable to reset password')}
                    />
                )}
                <Formik
                    validationSchema={schema}
                    onSubmit={(values) =>
                        resetPassword({
                            id,
                            token,
                            newPassword: values.password
                        })
                    }
                    initialValues={{ password: '', password1: '' }}
                >
                    {(formProps) => (
                        <form onSubmit={formProps.handleSubmit} className='flex flex-col gap-4'>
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
                                isPending={resetState.isLoading}
                            >
                                {t('Submit')}
                            </Button>
                        </form>
                    )}
                </Formik>
            </Frame>
        </Page>
    );
};

ResetPassword.propTypes = {
    id: PropTypes.string,
    token: PropTypes.string
};
ResetPassword.displayName = 'ResetPassword';

export default ResetPassword;
