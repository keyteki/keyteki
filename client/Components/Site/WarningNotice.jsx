import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { toast } from '@heroui/react';

import Dialog from './Dialog';
import Link from '../Navigation/Link';
import PendingButton from './PendingButton';
import { AppealsEmail } from '../../pages/Terms';
import { useAcknowledgeWarningMutation, useGetPendingWarningQuery } from '../../redux/api';

const ReadablePaths = ['/terms', '/privacy', '/logout'];

const termKey = (term) => (term === 'accounts' ? 'terms.accounts' : `terms.notallowed.${term}`);

const WarningNotice = ({ userId }) => {
    const { t } = useTranslation();
    const location = useLocation();
    const { data } = useGetPendingWarningQuery(userId, { refetchOnMountOrArgChange: true });
    const [acknowledgeWarning, { isLoading }] = useAcknowledgeWarningMutation();
    const warning = data?.warning;

    if (!warning || ReadablePaths.includes(location.pathname)) {
        return null;
    }

    const acknowledge = async () => {
        try {
            await acknowledgeWarning(warning.id).unwrap();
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
            title={t('warningnotice.title')}
            footer={
                <div className='flex justify-end'>
                    <PendingButton isPending={isLoading} onPress={acknowledge}>
                        {t('I understand')}
                    </PendingButton>
                </div>
            }
        >
            <div className='flex flex-col gap-3 pb-2 text-sm text-ink'>
                <p>{t('warningnotice.intro')}</p>
                <blockquote className='border-l-2 border-warning/60 px-3'>
                    {t(termKey(warning.term))}
                </blockquote>
                {warning.message && (
                    <>
                        <p>{t('warningnotice.message')}</p>
                        <blockquote className='border-l-2 border-gold-hair px-3 wrap-anywhere'>
                            {warning.message}
                        </blockquote>
                    </>
                )}
                <p>
                    <Trans
                        i18nKey='warningnotice.next'
                        components={{ terms: <Link href='/terms' /> }}
                    />
                </p>
                <p>
                    {t('terms.appeals')} <a href={`mailto:${AppealsEmail}`}>{AppealsEmail}</a>
                </p>
            </div>
        </Dialog>
    );
};

export default WarningNotice;
