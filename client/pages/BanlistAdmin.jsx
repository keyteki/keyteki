import React, { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import moment from 'moment';
import { Table, toast } from '@heroui/react';

import AdminPage from './AdminPage';
import Field from '../Components/Site/Field';
import Group from '../Components/Site/Group';
import Notice from '../Components/Site/Notice';
import ConfirmDialog from '../Components/Site/ConfirmDialog';
import PendingButton from '../Components/Site/PendingButton';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import { useAddBanlistMutation, useDeleteBanlistMutation, useGetBanlistQuery } from '../redux/api';

const BanlistAdmin = () => {
    const { isLoading, isError } = useGetBanlistQuery();
    const banlist = useSelector((state) => state.admin.banlist);
    const [addBanlist, { isLoading: isAdding }] = useAddBanlistMutation();
    const [deleteBanlist, { isLoading: isDeleting, originalArgs: deletingId }] =
        useDeleteBanlistMutation();
    const [ip, setIp] = useState('');
    const [search, setSearch] = useState('');
    const [deleting, setDeleting] = useState();

    const onAdd = async (event) => {
        event.preventDefault();
        try {
            await addBanlist(ip.trim()).unwrap();
            toast.success('Banlist item added successfully.');
            setIp('');
        } catch (err) {
            toast.danger(err.data?.message || 'The address could not be banned. Try again later.');
        }
    };

    const onDelete = async (entry) => {
        try {
            await deleteBanlist(entry.id).unwrap();
            toast.success('Banlist item deleted successfully.');
        } catch (err) {
            toast.danger(err.data?.message || 'The ban could not be removed. Try again later.');
        }
    };

    const entries = useMemo(() => {
        const term = search.trim().toLowerCase();

        return (banlist || []).filter(
            (entry) =>
                !term || [entry.ip, entry.user].some((field) => field?.toLowerCase().includes(term))
        );
    }, [banlist, search]);

    let list;
    if (isLoading) {
        list = <LoadingSpinner />;
    } else if (isError) {
        list = <Notice kind='error'>The ban list couldn&apos;t be loaded.</Notice>;
    } else {
        list = (
            <Table variant='secondary'>
                <Table.ScrollContainer>
                    <Table.Content aria-label='Banned addresses'>
                        <Table.Header>
                            <Table.Column isRowHeader>IP address</Table.Column>
                            <Table.Column>Added</Table.Column>
                            <Table.Column>Added by</Table.Column>
                            <Table.Column>
                                <span className='sr-only'>Actions</span>
                            </Table.Column>
                        </Table.Header>
                        <Table.Body
                            renderEmptyState={() => (
                                <p className='py-6 text-center text-sm text-ink-dim'>
                                    {search ? 'No bans match.' : 'Nobody is banned.'}
                                </p>
                            )}
                        >
                            {entries.map((entry) => (
                                <Table.Row key={entry.id} id={entry.id}>
                                    <Table.Cell className='font-mono text-sm text-ink'>
                                        {entry.ip}
                                    </Table.Cell>
                                    <Table.Cell className='whitespace-nowrap text-ink-dim'>
                                        {moment(entry.added).format('D MMM YYYY')}
                                    </Table.Cell>
                                    <Table.Cell className='text-ink-dim'>{entry.user}</Table.Cell>
                                    <Table.Cell>
                                        <div className='flex justify-end'>
                                            <PendingButton
                                                size='sm'
                                                variant='ghost'
                                                className='text-danger'
                                                isPending={isDeleting && deletingId === entry.id}
                                                onPress={() => setDeleting(entry)}
                                            >
                                                Remove
                                            </PendingButton>
                                        </div>
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table.Content>
                </Table.ScrollContainer>
            </Table>
        );
    }

    return (
        <AdminPage
            section='banlist'
            title='Ban list'
            description={`Addresses that can't log in or register. ${banlist?.length ?? 0} banned.`}
        >
            <Group title='Ban an address'>
                <form className='flex flex-wrap items-start gap-3' onSubmit={onAdd}>
                    <Field
                        className='min-w-0 flex-[1_1_16rem] sm:max-w-sm'
                        label='IP address'
                        value={ip}
                        onValueChange={setIp}
                        placeholder='203.0.113.7'
                        inputClassName='font-mono'
                    />
                    <PendingButton
                        type='submit'
                        variant='primary'
                        className='mt-6'
                        isDisabled={!ip.trim() || isAdding}
                        isPending={isAdding}
                    >
                        Ban
                    </PendingButton>
                </form>
            </Group>
            <Group
                title='Banned'
                badge={
                    <Field
                        aria-label='Search bans'
                        placeholder='Search addresses and admins'
                        value={search}
                        onValueChange={setSearch}
                        className='w-full max-w-64'
                    />
                }
            >
                {list}
            </Group>
            <ConfirmDialog
                isOpen={!!deleting}
                isDestructive
                title={deleting && `Unban ${deleting.ip}?`}
                message='They will be able to log in and register from this address again.'
                okLabel='Unban'
                cancelLabel='Keep the ban'
                onOpenChange={(open) => !open && setDeleting(undefined)}
                onCancel={() => setDeleting(undefined)}
                onOk={() => {
                    onDelete(deleting);
                    setDeleting(undefined);
                }}
            />
        </AdminPage>
    );
};

BanlistAdmin.displayName = 'BanlistAdmin';

export default BanlistAdmin;
