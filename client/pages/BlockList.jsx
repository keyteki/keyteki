import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { Table, toast } from '@heroui/react';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Field from '../Components/Site/Field';
import Notice from '../Components/Site/Notice';
import PendingButton from '../Components/Site/PendingButton';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import {
    useAddBlockListEntryMutation,
    useGetBlockListQuery,
    useRemoveBlockListEntryMutation
} from '../redux/api';
import { userActions } from '../redux/slices/userSlice';
import { lobbyAuthenticateRequested } from '../redux/socketActions';

const BlockList = () => {
    const user = useSelector((state) => state.account.user);
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const blockList = useSelector((state) => state.user.blockList);
    const [blockee, setBlockee] = useState('');
    const [fieldError, setFieldError] = useState();
    const [addBlockListEntry, addState] = useAddBlockListEntryMutation();
    const [removeBlockListEntry, deleteState] = useRemoveBlockListEntryMutation();
    const { isLoading } = useGetBlockListQuery(user?.username, { skip: !user });
    const removing = deleteState.isLoading ? deleteState.originalArgs?.blockee : undefined;

    useEffect(() => {
        if (addState.isSuccess) {
            toast.success(t('Blocklist entry added successfully'));
            setBlockee('');
            addState.reset();
            dispatch(userActions.clearBlockListStatus());
        }
    }, [addState, dispatch, t]);

    useEffect(() => {
        if (deleteState.isSuccess) {
            toast.success(t('Blocklist entry deleted successfully'));
            deleteState.reset();
            dispatch(lobbyAuthenticateRequested());
            dispatch(userActions.clearBlockListStatus());
        }
    }, [deleteState, dispatch, t]);

    const onBlock = (event) => {
        event.preventDefault();
        const username = blockee.trim();
        if (!username) {
            setFieldError(t('You must specify a username to block'));
            return;
        }

        setFieldError(undefined);
        addBlockListEntry({ username: user.username, blockee: username });
    };

    const error = addState.error?.data?.message || deleteState.error?.data?.message;

    return (
        <Page>
            <Frame title={t('Block list')} description={t('blocklist.explain')}>
                {isLoading || !blockList ? (
                    <LoadingSpinner />
                ) : (
                    <>
                        {error && <Notice kind='error'>{error}</Notice>}
                        <form className='flex flex-wrap items-start gap-3.5' onSubmit={onBlock}>
                            <Field
                                className='min-w-0 flex-[1_1_14rem]'
                                label={t('Username')}
                                placeholder={t('Enter username to block')}
                                value={blockee}
                                onValueChange={setBlockee}
                                isInvalid={!!fieldError}
                                errorMessage={fieldError}
                            />
                            <PendingButton
                                type='submit'
                                variant='primary'
                                className='mt-6'
                                isPending={addState.isLoading}
                            >
                                {t('Block')}
                            </PendingButton>
                        </form>
                        <Table variant='secondary'>
                            <Table.ScrollContainer>
                                <Table.Content aria-label={t('Users Blocked')}>
                                    <Table.Header>
                                        <Table.Column isRowHeader>
                                            {t('Users Blocked')}
                                        </Table.Column>
                                        <Table.Column>
                                            <span className='sr-only'>{t('Remove')}</span>
                                        </Table.Column>
                                    </Table.Header>
                                    <Table.Body
                                        renderEmptyState={() => (
                                            <p className='py-6 text-center text-sm text-ink-dim'>
                                                {t('No users currently blocked')}
                                            </p>
                                        )}
                                    >
                                        {blockList.map((blocked) => (
                                            <Table.Row key={blocked} id={blocked}>
                                                <Table.Cell>{blocked}</Table.Cell>
                                                <Table.Cell className='text-right'>
                                                    <PendingButton
                                                        size='sm'
                                                        variant='ghost'
                                                        className='text-danger'
                                                        isPending={removing === blocked}
                                                        isDisabled={
                                                            deleteState.isLoading &&
                                                            removing !== blocked
                                                        }
                                                        onPress={() =>
                                                            removeBlockListEntry({
                                                                username: user.username,
                                                                blockee: blocked
                                                            })
                                                        }
                                                    >
                                                        {t('Unblock')}
                                                    </PendingButton>
                                                </Table.Cell>
                                            </Table.Row>
                                        ))}
                                    </Table.Body>
                                </Table.Content>
                            </Table.ScrollContainer>
                        </Table>
                    </>
                )}
            </Frame>
        </Page>
    );
};

BlockList.displayName = 'BlockList';

export default BlockList;
