import React from 'react';
import HCaptcha from '@hcaptcha/react-hcaptcha';
import { Formik } from 'formik';
import * as yup from 'yup';
import { Button, toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import Notice from '../Components/Site/Notice';
import ApiStatus from '../Components/Site/ApiStatus';
import Page from '../Components/Site/Page';
import Field from '../Components/Site/Field';
import Frame from '../Components/Site/Frame';
import { useForgotPasswordMutation } from '../redux/api';

const ForgotPassword = () => {
    const { t } = useTranslation();
    const hcaptchaSiteKey =
        import.meta.env.VITE_HCAPTCHA_SITEKEY || '10000000-ffff-ffff-ffff-000000000001';
    const [forgotPassword, forgotState] = useForgotPasswordMutation();

    const apiState = forgotState.isUninitialized
        ? null
        : {
              loading: forgotState.isLoading,
              success: false,
              message: forgotState.error?.data?.message
          };

    React.useEffect(() => {
        if (forgotState.isSuccess) {
            toast.success(
                t(
                    'Your request was submitted.  If the username you entered is registered with the site, an email will be sent to the address registered on the account, detailing what to do next.'
                )
            );
            forgotState.reset();
        }
    }, [forgotState, t]);

    const initialValues = {
        username: '',
        captchaValue: ''
    };

    const schema = yup.object({
        username: yup.string().required(t('You must enter your username or email address.')),
        captchaValue: yup.string().required(t('You must complete the captcha.')).nullable()
    });

    return (
        <Page size='narrow'>
            <Frame title={t('Forgot password')}>
                {!apiState ? (
                    <Notice>
                        {t(
                            'To start the password recovery process, please enter your username or email address and click the submit button.'
                        )}
                    </Notice>
                ) : null}
                <ApiStatus state={apiState} onClose={() => forgotState.reset()} />
                <Formik
                    validationSchema={schema}
                    onSubmit={(values) => {
                        localStorage.removeItem('token');
                        localStorage.removeItem('refreshToken');
                        forgotPassword({
                            username: values.username,
                            captcha: values.captchaValue
                        });
                    }}
                    initialValues={initialValues}
                >
                    {(formProps) => (
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                formProps.handleSubmit(event);
                            }}
                            className='flex flex-col gap-4'
                        >
                            <Field
                                label={t('Username')}
                                type='text'
                                {...formProps.getFieldProps('username')}
                                isInvalid={
                                    !!(formProps.touched.username && formProps.errors.username)
                                }
                                errorMessage={formProps.errors.username}
                            />

                            <div>
                                <HCaptcha
                                    sitekey={hcaptchaSiteKey}
                                    theme={
                                        document.documentElement.dataset.theme === 'light'
                                            ? 'light'
                                            : 'dark'
                                    }
                                    onVerify={(value) =>
                                        formProps.setFieldValue('captchaValue', value, true)
                                    }
                                    onExpire={() =>
                                        formProps.setFieldValue('captchaValue', '', true)
                                    }
                                />
                                {formProps.errors.captchaValue ? (
                                    <div className='mt-1 text-sm text-danger'>
                                        {formProps.errors.captchaValue}
                                    </div>
                                ) : null}
                            </div>

                            <Button
                                className='w-full'
                                type='submit'
                                variant='primary'
                                isPending={forgotState.isLoading}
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

ForgotPassword.displayName = 'ForgotPassword';

export default ForgotPassword;
