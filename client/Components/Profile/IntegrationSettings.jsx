import React from 'react';
import { toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import Field from '../Site/Field';
import Group from '../Site/Group';
import PendingButton from '../Site/PendingButton';
import Tag from '../Site/Tag';
import PatreonImage from '../../assets/img/Patreon_Mark_Coral.jpg';
import { PatreonStateKey } from '../../constants';
import { useGetPatreonConfigQuery, useUnlinkPatreonMutation } from '../../redux/api';

// Ties the Patreon callback to this browser session, so a link started elsewhere is refused
const getPatreonOAuthState = () => {
    try {
        let state = window.sessionStorage.getItem(PatreonStateKey);
        if (!state) {
            state = Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
                byte.toString(16).padStart(2, '0')
            ).join('');
            window.sessionStorage.setItem(PatreonStateKey, state);
        }

        return state;
    } catch {
        return undefined;
    }
};

const IntegrationSettings = ({ user, formProps }) => {
    const { t } = useTranslation();
    const { data: patreonConfig } = useGetPatreonConfigQuery();
    const [unlinkPatreon, { isLoading: isUnlinking }] = useUnlinkPatreonMutation();
    const isPatreonLinked = !!user.patreon;

    const patreonUrl = patreonConfig?.clientId
        ? `https://www.patreon.com/oauth2/authorize?${new URLSearchParams({
              response_type: 'code',
              client_id: patreonConfig.clientId,
              redirect_uri: patreonConfig.callbackUrl,
              scope: 'identity',
              state: getPatreonOAuthState() || ''
          }).toString()}`
        : undefined;

    const onUnlink = async () => {
        try {
            await unlinkPatreon().unwrap();
            toast.success(t('Patreon unlinked'));
        } catch (err) {
            toast.danger(
                err?.data?.message ||
                    t('An error occurred unlinking your Patreon account. Please try again later.')
            );
        }
    };

    return (
        <>
            <Group
                title='Patreon'
                description={t(
                    'Link your Patreon account to receive supporter benefits on this site. Linking and unlinking happen straight away.'
                )}
            >
                <div className='flex flex-wrap items-center gap-3 border-y border-gold-hair px-0.5 py-3'>
                    <img src={PatreonImage} alt='' className='h-8 rounded-sm' />
                    <span className='min-w-32 flex-1'>
                        <Tag>{isPatreonLinked ? t('Linked') : t('Not linked')}</Tag>
                    </span>
                    {isPatreonLinked ? (
                        <PendingButton
                            size='sm'
                            variant='tertiary'
                            isPending={isUnlinking}
                            onPress={onUnlink}
                        >
                            {t('Unlink')}
                        </PendingButton>
                    ) : (
                        <PendingButton
                            size='sm'
                            variant='tertiary'
                            isDisabled={!patreonUrl}
                            onPress={() => window.location.assign(patreonUrl)}
                        >
                            {t('Link Patreon account')}
                        </PendingButton>
                    )}
                </div>
            </Group>
            <Group
                title='Challonge'
                description={t(
                    'Tournament organisers can run Challonge tournaments from the tournament lobby with an API key.'
                )}
            >
                <div className='grid gap-4 sm:grid-cols-2'>
                    <Field
                        {...formProps.getFieldProps('challongeApiKey')}
                        type='password'
                        label={t('Challonge API Key')}
                        autoComplete='off'
                    />
                    <Field
                        {...formProps.getFieldProps('challongeApiSubdomain')}
                        label={t('Challonge API Subdomain')}
                        autoComplete='off'
                    />
                </div>
            </Group>
        </>
    );
};

export default IntegrationSettings;
