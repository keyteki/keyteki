import React from 'react';
import { Formik } from 'formik';
import * as yup from 'yup';
import { Button, Spinner } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import Field from './Site/Field';
import Link from './Navigation/Link';

const initialValues = {
    username: '',
    password: ''
};

const Login = ({ onSubmit, isPending }) => {
    const { t } = useTranslation();

    const schema = yup.object({
        username: yup.string().required(t('You must specify a username')),
        password: yup.string().required(t('You must specify a password'))
    });

    return (
        <Formik validationSchema={schema} onSubmit={onSubmit} initialValues={initialValues}>
            {(formProps) => (
                <form onSubmit={formProps.handleSubmit} className='flex flex-col gap-4'>
                    <Field
                        label={t('Username')}
                        autoComplete='username'
                        {...formProps.getFieldProps('username')}
                        isInvalid={!!(formProps.errors.username && formProps.touched.username)}
                        errorMessage={formProps.errors.username}
                    />
                    <div className='flex flex-col gap-1.5'>
                        <Field
                            label={t('Password')}
                            type='password'
                            autoComplete='current-password'
                            {...formProps.getFieldProps('password')}
                            isInvalid={!!(formProps.errors.password && formProps.touched.password)}
                            errorMessage={formProps.errors.password}
                        />
                        <Link href='/forgot' className='self-end text-sm text-gold hover:text-ink'>
                            {t('Forgotten your password?')}
                        </Link>
                    </div>
                    <Button
                        className='w-full'
                        isPending={isPending}
                        type='submit'
                        variant='primary'
                    >
                        {isPending && <Spinner color='current' size='sm' />}
                        <span className='contents'>{t('Login')}</span>
                    </Button>
                    <p className='border-t border-gold-hair pt-4 text-center text-sm text-ink-dim'>
                        {t('New to the site?')}{' '}
                        <Link href='/register' className='text-gold hover:text-ink'>
                            {t('Register an account')}
                        </Link>
                    </p>
                </form>
            )}
        </Formik>
    );
};

export default Login;
