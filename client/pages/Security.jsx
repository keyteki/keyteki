import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import moment from 'moment';
import { Table, toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Notice from '../Components/Site/Notice';
import ConfirmDialog from '../Components/Site/ConfirmDialog';
import PendingButton from '../Components/Site/PendingButton';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import { useGetActiveSessionsQuery, useRemoveSessionMutation } from '../redux/api';
import { userActions } from '../redux/slices/userSlice';

const Security = () => {
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const [sessionToRemove, setSessionToRemove] = useState(null);
    const user = useSelector((state) => state.account.user);
    const sessionRemoved = useSelector((state) => state.user.sessionRemoved);
    const sessions = useSelector((state) => state.user.sessions);
    const { isLoading, isError, error } = useGetActiveSessionsQuery(user?.username, {
        skip: !user
    });
    const [removeSession, { isLoading: isRemoving, originalArgs }] = useRemoveSessionMutation();
    const removingId = isRemoving ? originalArgs?.sessionId : undefined;

    useEffect(() => {
        if (sessionRemoved) {
            toast.success(t('Session removed successfully'));
            dispatch(userActions.clearSessionStatus());
        }
    }, [dispatch, sessionRemoved, t]);

    const content = () => {
        if (isLoading) {
            return <LoadingSpinner label={t('Loading session details from the server...')} />;
        }

        if (isError) {
            return <Notice kind='error'>{error?.data?.message}</Notice>;
        }

        return (
            <Table variant='secondary'>
                <Table.ScrollContainer>
                    <Table.Content aria-label={t('Active Sessions')}>
                        <Table.Header>
                            <Table.Column isRowHeader>{t('IP Address')}</Table.Column>
                            <Table.Column>{t('Last Used')}</Table.Column>
                            <Table.Column>
                                <span className='sr-only'>{t('Remove')}</span>
                            </Table.Column>
                        </Table.Header>
                        <Table.Body
                            renderEmptyState={() => (
                                <p className='py-6 text-center text-sm text-ink-dim'>
                                    {t(
                                        "You have no active sessions. This shouldn't really happen."
                                    )}
                                </p>
                            )}
                        >
                            {(sessions || []).map((session) => (
                                <Table.Row key={session.id} id={session.id}>
                                    <Table.Cell>{session.ip}</Table.Cell>
                                    <Table.Cell className='tabular-nums text-ink-dim'>
                                        {moment(session.lastUsed).format('YYYY-MM-DD HH:mm')}
                                    </Table.Cell>
                                    <Table.Cell className='text-right'>
                                        <PendingButton
                                            size='sm'
                                            variant='ghost'
                                            className='text-danger'
                                            isPending={removingId === session.id}
                                            isDisabled={isRemoving && removingId !== session.id}
                                            onPress={() => setSessionToRemove(session)}
                                        >
                                            {t('Remove')}
                                        </PendingButton>
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table.Content>
                </Table.ScrollContainer>
            </Table>
        );
    };

    return (
        <Page>
            <Frame title={t('Active Sessions')} description={t('security.note')}>
                {content()}
            </Frame>
            <ConfirmDialog
                isOpen={!!sessionToRemove}
                onOpenChange={(open) => !open && setSessionToRemove(null)}
                title={t('Remove session')}
                message={t(
                    'Are you sure you want to remove this session? It will be logged out and any games in progress may be abandoned.'
                )}
                okLabel={t('Remove')}
                cancelLabel={t('Cancel')}
                isDestructive
                onOk={() =>
                    removeSession({ username: user.username, sessionId: sessionToRemove.id })
                }
            />
        </Page>
    );
};

Security.displayName = 'Security';

export default Security;
