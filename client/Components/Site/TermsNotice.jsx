import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, toast } from '@heroui/react';

import Dialog from './Dialog';
import Link from '../Navigation/Link';
import PendingButton from './PendingButton';
import { useAcceptTermsMutation } from '../../redux/api';
import { accountActions } from '../../redux/slices/accountSlice';

const ReadablePaths = ['/terms', '/privacy', '/logout'];

const TermsNotice = ({ user }) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const location = useLocation();
    const [acceptTerms, { isLoading }] = useAcceptTermsMutation();

    if (!user?.mustAcceptTerms || ReadablePaths.includes(location.pathname)) {
        return null;
    }

    const accept = async () => {
        try {
            await acceptTerms().unwrap();
            dispatch(accountActions.termsAccepted());
        } catch {
            toast.danger(t('Something went wrong, please try again'));
        }
    };

    return (
        <Dialog
            isOpen
            isDismissable={false}
            onOpenChange={() => {}}
            closeClassName='hidden'
            title={t('Terms of Use')}
            footer={
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={() => navigate('/logout')}>
                        {t('Logout')}
                    </Button>
                    <PendingButton isPending={isLoading} onPress={accept}>
                        {t('I agree')}
                    </PendingButton>
                </div>
            }
        >
            <div className='flex flex-col gap-3 pb-2 text-sm text-ink'>
                <p>{t('termsnotice.intro')}</p>
                <ul className='list-disc pl-5'>
                    <li>{t('termsnotice.conduct')}</li>
                    <li>{t('termsnotice.reporting')}</li>
                    <li>{t('termsnotice.moderation')}</li>
                </ul>
                <p>
                    <Trans
                        i18nKey='termsnotice.read'
                        components={{
                            terms: <Link href='/terms' />,
                            privacy: <Link href='/privacy' />
                        }}
                    />
                </p>
            </div>
        </Dialog>
    );
};

export default TermsNotice;
