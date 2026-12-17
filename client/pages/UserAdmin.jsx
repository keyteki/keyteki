import React, { useEffect, useRef, useState } from 'react';
import moment from 'moment';
import { Button, Table, toast } from '@heroui/react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { faSearch } from '@fortawesome/free-solid-svg-icons';

import AdminPage from './AdminPage';
import Icon from '../Components/Icon';
import Field from '../Components/Site/Field';
import Group from '../Components/Site/Group';
import Notice from '../Components/Site/Notice';
import SaveBar from '../Components/Site/SaveBar';
import SettingSwitch from '../Components/Site/SettingSwitch';
import PendingButton from '../Components/Site/PendingButton';
import RenameDialog from '../Components/Admin/RenameDialog';
import { useFindUserQuery, useSaveUserMutation } from '../redux/api';
import { clearUserSessions } from '../redux/slices/adminSlice';

const defaultPermissions = {
    canEditNews: false,
    canManageUsers: false,
    canManagePermissions: false,
    canManageGames: false,
    canManageNodes: false,
    canModerateChat: false,
    canVerifyDecks: false,
    canManageBanlist: false,
    canManageMotd: false,
    canManageTournaments: false,
    canManageBanners: false,
    isAdmin: false,
    isBot: false,
    isContributor: false,
    isSupporter: false,
    isWinner: false,
    isPreviousWinner: false
};

const permissionGroups = [
    {
        title: 'Permissions',
        items: [
            { name: 'canEditNews', label: 'News Editor' },
            { name: 'canManageUsers', label: 'User Manager' },
            { name: 'canManagePermissions', label: 'Permissions Manager' },
            { name: 'canManageGames', label: 'Games Manager' },
            { name: 'canManageNodes', label: 'Node Manager' },
            { name: 'canModerateChat', label: 'Chat Moderator' },
            { name: 'canVerifyDecks', label: 'Deck Verifier' },
            { name: 'canManageBanlist', label: 'Banlist Manager' },
            { name: 'canManageMotd', label: 'Motd Manager' },
            { name: 'canManageTournaments', label: 'Tournaments Manager' },
            { name: 'canManageBanners', label: 'Banner Manager' },
            { name: 'isAdmin', label: 'Site Admin' }
        ]
    },
    {
        title: 'Badges',
        items: [
            { name: 'isContributor', label: 'Contributor' },
            { name: 'isSupporter', label: 'Supporter' },
            {
                name: 'keepsSupporterWithNoPatreon',
                label: 'Keep supporter',
                hint: "Don't remove supporter when Patreon expires or unlinks."
            },
            { name: 'isWinner', label: 'Tournament Winner' },
            { name: 'isPreviousWinner', label: 'Previous Tournament Winner' },
            {
                name: 'isBot',
                label: 'AI bot',
                hint: 'Marks the account as a bot to other players and keeps its games out of deck records.'
            }
        ]
    }
];

const SwitchGrid = ({ children }) => (
    <div className='grid grid-cols-1 gap-x-8 border-t border-gold-hair md:grid-cols-2'>
        {React.Children.map(children, (child) => (
            <div className='border-b border-gold-hair'>
                {React.cloneElement(child, { className: 'flex w-full items-stretch' })}
            </div>
        ))}
    </div>
);

const UserAdmin = () => {
    const currentUser = useSelector((state) => state.admin.currentUser);
    const user = useSelector((state) => state.account.user);
    const dispatch = useDispatch();
    const [searchParams] = useSearchParams();
    const [search, setSearch] = useState(() => searchParams.get('username') || '');
    const [searchUsername, setSearchUsername] = useState(search);
    const findUserState = useFindUserQuery(searchUsername, { skip: !searchUsername });
    const [saveUser, saveState] = useSaveUserMutation();
    const [isClearingSessions, setIsClearingSessions] = useState(false);
    const [isRenaming, setIsRenaming] = useState(false);
    const [permissions, setPermissions] = useState(currentUser?.permissions || defaultPermissions);
    const [verified, setVerified] = useState(!!currentUser?.verified);
    const [disabled, setDisabled] = useState(!!currentUser?.disabled);
    const loadedRef = useRef();
    const canManagePermissions = !!user?.permissions?.canManagePermissions;

    const reset = () => {
        setPermissions(currentUser?.permissions || defaultPermissions);
        setDisabled(!!currentUser?.disabled);
        setVerified(!!currentUser?.verified);
    };

    useEffect(() => {
        if (currentUser && loadedRef.current !== currentUser) {
            loadedRef.current = currentUser;
            setPermissions(currentUser.permissions || defaultPermissions);
            setDisabled(!!currentUser.disabled);
            setVerified(!!currentUser.verified);
        }
    }, [currentUser]);

    useEffect(() => {
        if (saveState.isSuccess) {
            toast.success('User details saved.');
            saveState.reset();
        } else if (saveState.isError) {
            toast.danger(saveState.error?.data?.message || 'Unable to save user details.');
            saveState.reset();
        }
    }, [saveState]);

    const findError = findUserState.isError
        ? findUserState.error?.status === 404
            ? `There is no user called ${searchUsername}.`
            : findUserState.error?.data?.message || 'The user could not be loaded.'
        : undefined;

    const isDirty =
        !!currentUser &&
        (disabled !== !!currentUser.disabled ||
            verified !== !!currentUser.verified ||
            JSON.stringify(permissions) !==
                JSON.stringify(currentUser.permissions || defaultPermissions));

    const handleClearSessions = () => {
        if (!currentUser?.username || isClearingSessions) {
            return;
        }

        setIsClearingSessions(true);
        dispatch(clearUserSessions(currentUser.username));

        setTimeout(async () => {
            try {
                await findUserState.refetch?.();
                toast.success('Sessions cleared.');
            } catch {
                toast.danger('Unable to refresh sessions.');
            } finally {
                setIsClearingSessions(false);
            }
        }, 1500);
    };

    const showUser = currentUser && !findError && searchUsername;

    return (
        <AdminPage
            section='users'
            title={showUser ? currentUser.username : 'Users'}
            description={
                showUser
                    ? `${currentUser.email}, registered ${moment(currentUser.registered).format(
                          'D MMM YYYY'
                      )}`
                    : 'Find a player by username to change their account.'
            }
            footer={
                showUser && (
                    <SaveBar
                        form='user-admin'
                        isDirty={isDirty}
                        isSaving={saveState.isLoading}
                        onDiscard={reset}
                    />
                )
            }
        >
            <form
                className='flex flex-wrap items-start gap-3'
                onSubmit={(event) => {
                    event.preventDefault();
                    if (search.trim()) {
                        setSearchUsername(search.trim());
                    }
                }}
            >
                <Field
                    aria-label='Username'
                    className='min-w-0 flex-[1_1_16rem] sm:max-w-sm'
                    placeholder='Username'
                    value={search}
                    onValueChange={setSearch}
                    startContent={<Icon icon={faSearch} className='text-ink-faint' />}
                />
                <PendingButton
                    type='submit'
                    variant='tertiary'
                    isDisabled={!search.trim()}
                    isPending={findUserState.isFetching}
                >
                    Find
                </PendingButton>
            </form>
            {findError && <Notice kind='error'>{findError}</Notice>}
            {isRenaming && (
                <RenameDialog
                    username={currentUser.username}
                    onClose={() => setIsRenaming(false)}
                    onRenamed={(username) => {
                        setSearch(username);
                        setSearchUsername(username);
                    }}
                />
            )}
            {showUser && (
                <form
                    id='user-admin'
                    className='flex flex-col gap-7.5'
                    onSubmit={(event) => {
                        event.preventDefault();
                        saveUser({ ...currentUser, disabled, permissions, verified });
                    }}
                >
                    <Group
                        title='Account'
                        badge={
                            <Button size='sm' variant='ghost' onPress={() => setIsRenaming(true)}>
                                Rename
                            </Button>
                        }
                    >
                        <SwitchGrid>
                            <SettingSwitch
                                label='Disabled'
                                hint="They can't log in."
                                isSelected={disabled}
                                onValueChange={setDisabled}
                            />
                            <SettingSwitch
                                label='Verified'
                                hint='Their email address is confirmed.'
                                isSelected={verified}
                                onValueChange={setVerified}
                            />
                        </SwitchGrid>
                    </Group>
                    {canManagePermissions &&
                        permissionGroups.map((group) => (
                            <Group key={group.title} title={group.title}>
                                <SwitchGrid>
                                    {group.items.map((item) => (
                                        <SettingSwitch
                                            key={item.name}
                                            label={item.label}
                                            hint={item.hint}
                                            isSelected={!!permissions[item.name]}
                                            onValueChange={(isSelected) =>
                                                setPermissions({
                                                    ...permissions,
                                                    [item.name]: isSelected
                                                })
                                            }
                                        />
                                    ))}
                                </SwitchGrid>
                            </Group>
                        ))}
                    {currentUser.linkedAccounts?.length > 0 && (
                        <Group
                            title='Possibly linked accounts'
                            description='Accounts that have logged in from the same addresses.'
                        >
                            <div className='flex flex-wrap gap-1.5'>
                                {currentUser.linkedAccounts.map((name) => (
                                    <Button
                                        key={name}
                                        size='sm'
                                        variant='tertiary'
                                        onPress={() => {
                                            setSearch(name);
                                            setSearchUsername(name);
                                        }}
                                    >
                                        {name}
                                    </Button>
                                ))}
                            </div>
                        </Group>
                    )}
                    {currentUser.tokens && (
                        <Group
                            title='Sessions'
                            badge={
                                <PendingButton
                                    size='sm'
                                    variant='ghost'
                                    className='text-danger'
                                    isDisabled={
                                        isClearingSessions || currentUser.tokens.length === 0
                                    }
                                    isPending={isClearingSessions}
                                    onPress={handleClearSessions}
                                >
                                    Clear sessions
                                </PendingButton>
                            }
                        >
                            <Table variant='secondary'>
                                <Table.ScrollContainer>
                                    <Table.Content aria-label='Sessions'>
                                        <Table.Header>
                                            <Table.Column isRowHeader>IP address</Table.Column>
                                            <Table.Column>Last used</Table.Column>
                                        </Table.Header>
                                        <Table.Body
                                            renderEmptyState={() => (
                                                <p className='py-6 text-center text-sm text-ink-dim'>
                                                    No sessions.
                                                </p>
                                            )}
                                        >
                                            {currentUser.tokens.map((token, index) => (
                                                <Table.Row
                                                    key={token.id ?? index}
                                                    id={token.id ?? index}
                                                >
                                                    <Table.Cell className='font-mono text-sm'>
                                                        {token.ip}
                                                    </Table.Cell>
                                                    <Table.Cell className='tabular-nums text-ink-dim'>
                                                        {moment(token.lastUsed).format(
                                                            'YYYY-MM-DD HH:mm'
                                                        )}
                                                    </Table.Cell>
                                                </Table.Row>
                                            ))}
                                        </Table.Body>
                                    </Table.Content>
                                </Table.ScrollContainer>
                            </Table>
                        </Group>
                    )}
                </form>
            )}
        </AdminPage>
    );
};

UserAdmin.displayName = 'UserAdmin';

export default UserAdmin;
