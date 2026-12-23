import React, { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Button, Checkbox, toast } from '@heroui/react';
import classNames from 'classnames';
import moment from 'moment';

import AdminPage from './AdminPage';
import Pager from '../Components/Site/Pager';
import Tag from '../Components/Site/Tag';
import Notice from '../Components/Site/Notice';
import PendingButton from '../Components/Site/PendingButton';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import { TextAreaField } from '../Components/Site/Field';
import { ReportReasons } from '../Components/Reports/ReportDialog';
import RenameDialog from '../Components/Admin/RenameDialog';
import WarnDialog, { MessageNotRemoved, WarningTerms } from '../Components/Admin/WarnDialog';
import {
    useGetReportsQuery,
    useResolveReportMutation,
    useSetChatBannedMutation
} from '../redux/api';

const Statuses = [
    { value: 'open', label: 'Open' },
    { value: 'actioned', label: 'Actioned' },
    { value: 'dismissed', label: 'Dismissed' }
];

const ReasonLabels = Object.fromEntries(
    ReportReasons.map((reason) => [reason.value, reason.label])
);

const TermLabels = Object.fromEntries(WarningTerms.map((term) => [term.id, term.label]));

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const historyLabel = (report) => {
    const parts = [];
    if (report.otherReports > 0) {
        parts.push(
            `${plural(report.otherReports, 'other report')} from ${plural(report.otherReporters, 'player')}, ${report.otherReportsActioned} actioned`
        );
    }
    if (report.otherWarnings > 0) {
        parts.push(
            `${plural(report.otherWarnings, 'other warning')}, the last ${moment(report.lastWarnedAt).fromNow()}`
        );
    }

    return parts.length > 0 ? parts.join(' · ') : 'No other reports or warnings';
};

const sourceLabel = (report) => {
    const gameName = report.snapshot?.gameName;
    switch (report.source) {
        case 'lobby':
            return 'Lobby chat';
        case 'pendinggame':
            return `Chat in ${gameName ? `"${gameName}"` : 'a game'}, before it started`;
        case 'game':
            return `Chat in ${gameName ? `"${gameName}"` : 'a game'}`;
        default:
            if (!gameName) {
                return 'Player';
            }
            return `${report.snapshot.role === 'spectator' ? 'Spectator' : 'Player'} in "${gameName}"`;
    }
};

const ChatSnapshot = ({ messages }) => {
    // The latest chat matters most: a reported message is always the last
    const scrollToEnd = useCallback((list) => {
        if (list) {
            list.scrollTop = list.scrollHeight;
        }
    }, []);
    const reportedDay = moment(messages.at(-1)?.time);

    return (
        <ol
            ref={scrollToEnd}
            className='flex max-h-72 flex-col gap-0.5 overflow-y-auto border border-gold-hair bg-well p-2 text-sm'
        >
            {messages.map((message) => (
                <li
                    key={message.id}
                    className={classNames(
                        'flex gap-2 px-1.5 py-0.5',
                        message.reported &&
                            'bg-danger/10 shadow-[inset_2px_0_0_var(--color-danger)]'
                    )}
                >
                    <time className='shrink-0 text-xs leading-5 tabular-nums text-ink-faint'>
                        {moment(message.time).format(
                            reportedDay.isSame(message.time, 'day') ? 'H:mm' : 'D MMM H:mm'
                        )}
                    </time>
                    <span className='shrink-0 font-semibold text-ink'>{message.from}</span>
                    <span
                        className={classNames(
                            'min-w-0 wrap-anywhere',
                            message.deleted ? 'text-ink-faint line-through' : 'text-ink'
                        )}
                    >
                        {message.text}
                    </span>
                </li>
            ))}
        </ol>
    );
};

const Snapshot = ({ report }) => {
    const { username, gameName, messages } = report.snapshot;
    if (report.source !== 'user') {
        return <ChatSnapshot messages={messages} />;
    }

    return (
        <>
            <p className='text-sm text-ink-dim'>
                Reported username: <span className='text-ink'>{username}</span>
            </p>
            {messages?.length > 0 && <ChatSnapshot messages={messages} />}
            {gameName && !messages?.length && (
                <p className='text-sm text-ink-faint'>
                    {messages
                        ? 'Nobody had chatted in this game when the report was sent.'
                        : 'No chat was saved with this report.'}
                </p>
            )}
        </>
    );
};

const ReportRow = ({ report, canManageUsers }) => {
    const [note, setNote] = useState(report.moderatorNote || '');
    const [deleteMessage, setDeleteMessage] = useState(true);
    const [resolveReport, { isLoading: isResolving, originalArgs }] = useResolveReportMutation();
    const [setChatBanned, { isLoading: isBanning }] = useSetChatBannedMutation();
    const [isRenaming, setIsRenaming] = useState(false);
    const [isWarning, setIsWarning] = useState(false);
    const isOpen = report.status === 'open';
    const reportedMessage = report.snapshot.messages?.find((message) => message.reported);
    const canDeleteMessage = isOpen && report.source === 'lobby' && !reportedMessage?.deleted;

    const resolve = async (status) => {
        try {
            const result = await resolveReport({
                id: report.id,
                status,
                note,
                deleteMessage: canDeleteMessage && status === 'actioned' && deleteMessage
            }).unwrap();
            toast.success(status === 'open' ? 'Report reopened' : 'Report closed');
            if (result.messageNotRemoved) {
                toast.warning(MessageNotRemoved);
            }
        } catch (err) {
            toast.danger(err?.data?.message || 'The report could not be saved. Try again later.');
        }
    };

    const toggleChatBan = async () => {
        const chatBanned = !report.reportedUserChatBanned;
        try {
            await setChatBanned({ username: report.reportedUser, chatBanned }).unwrap();
            toast.success(
                chatBanned
                    ? `${report.reportedUser} can no longer chat`
                    : `${report.reportedUser} can chat again`
            );
        } catch (err) {
            toast.danger(err?.data?.message || 'The chat ban could not be saved. Try again later.');
        }
    };

    return (
        <li className='flex flex-col gap-3 border-b border-gold-hair py-4'>
            <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
                <span className='font-semibold text-ink'>{ReasonLabels[report.reason]}</span>
                <span className='text-sm text-ink-dim'>{sourceLabel(report)}</span>
                <time
                    className='ms-auto text-xs text-ink-faint'
                    dateTime={report.createdAt}
                    title={moment(report.createdAt).format('D MMM YYYY H:mm')}
                >
                    {moment(report.createdAt).fromNow()}
                </time>
            </div>
            <p className='flex flex-wrap items-center gap-2 text-sm text-ink-dim'>
                <span>
                    <span className='text-ink'>{report.reportedUser}</span> reported by{' '}
                    {report.reporter}
                </span>
                {report.reportedUserChatBanned && <Tag tone='warning'>Banned from chat</Tag>}
                {report.reportedUserDisabled && <Tag tone='danger'>Account disabled</Tag>}
            </p>
            <p className='text-xs text-ink-faint'>{historyLabel(report)}</p>
            {report.details && (
                <blockquote className='border-l-2 border-gold-hair px-3 text-sm text-ink wrap-anywhere'>
                    {report.details}
                </blockquote>
            )}
            <Snapshot report={report} />
            {isOpen ? (
                <div className='flex flex-col gap-3'>
                    <TextAreaField
                        label='Note'
                        description='Only moderators see this.'
                        value={note}
                        onValueChange={setNote}
                        minRows={2}
                        maxLength={1000}
                    />
                    {canDeleteMessage && (
                        <Checkbox isSelected={deleteMessage} onChange={setDeleteMessage}>
                            <Checkbox.Content className='flex items-center gap-2'>
                                <Checkbox.Control>
                                    <Checkbox.Indicator />
                                </Checkbox.Control>
                                <span className='text-sm text-ink'>
                                    Remove the message from the lobby when actioned
                                </span>
                            </Checkbox.Content>
                        </Checkbox>
                    )}
                </div>
            ) : (
                <p className='text-sm text-ink-dim'>
                    {report.status === 'dismissed'
                        ? 'Dismissed'
                        : report.warningTerm
                          ? `Warned for ${TermLabels[report.warningTerm]?.toLowerCase()}`
                          : 'Actioned'}
                    {report.handledBy && ` by ${report.handledBy}`}
                    {report.handledAt && ` ${moment(report.handledAt).fromNow()}`}
                    {report.moderatorNote && (
                        <span className='block text-ink wrap-anywhere'>{report.moderatorNote}</span>
                    )}
                </p>
            )}
            <div className='flex flex-wrap gap-2'>
                {isOpen ? (
                    <>
                        <PendingButton
                            size='sm'
                            variant='primary'
                            isDisabled={isResolving}
                            isPending={isResolving && originalArgs?.status === 'actioned'}
                            onPress={() => resolve('actioned')}
                        >
                            Actioned
                        </PendingButton>
                        <PendingButton
                            size='sm'
                            variant='tertiary'
                            isDisabled={isResolving}
                            isPending={isResolving && originalArgs?.status === 'dismissed'}
                            onPress={() => resolve('dismissed')}
                        >
                            Dismiss
                        </PendingButton>
                        <Button
                            size='sm'
                            variant='secondary'
                            isDisabled={isResolving}
                            onPress={() => setIsWarning(true)}
                        >
                            Warn {report.reportedUser}
                        </Button>
                    </>
                ) : (
                    <PendingButton
                        size='sm'
                        variant='tertiary'
                        isDisabled={isResolving}
                        isPending={isResolving}
                        onPress={() => resolve('open')}
                    >
                        Reopen
                    </PendingButton>
                )}
                <PendingButton
                    size='sm'
                    variant='ghost'
                    className={report.reportedUserChatBanned ? undefined : 'text-danger'}
                    isDisabled={isBanning}
                    isPending={isBanning}
                    onPress={toggleChatBan}
                >
                    {report.reportedUserChatBanned
                        ? `Let ${report.reportedUser} chat again`
                        : `Ban ${report.reportedUser} from chat`}
                </PendingButton>
                <Button size='sm' variant='ghost' onPress={() => setIsRenaming(true)}>
                    Rename {report.reportedUser}
                </Button>
                {canManageUsers && (
                    <Button
                        size='sm'
                        variant='ghost'
                        onPress={() =>
                            window.open(
                                `/users?username=${encodeURIComponent(report.reportedUser)}`
                            )
                        }
                    >
                        Manage {report.reportedUser}
                    </Button>
                )}
            </div>
            {isWarning && (
                <WarnDialog
                    report={report}
                    note={note}
                    deleteMessage={canDeleteMessage && deleteMessage}
                    onClose={() => setIsWarning(false)}
                />
            )}
            {isRenaming && (
                <RenameDialog username={report.reportedUser} onClose={() => setIsRenaming(false)} />
            )}
        </li>
    );
};

const ReportsAdmin = () => {
    const permissions = useSelector((state) => state.account.user?.permissions);
    const [status, setStatus] = useState('open');
    const [page, setPage] = useState(1);
    const { data, isLoading, isFetching, isError } = useGetReportsQuery({ status, page });

    const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
    useEffect(() => {
        if (page > lastPage) {
            setPage(lastPage);
        }
    }, [lastPage, page]);

    const chooseStatus = (value) => {
        setStatus(value);
        setPage(1);
    };

    let content;
    if (isLoading) {
        content = <LoadingSpinner className='py-10' />;
    } else if (isError) {
        content = <Notice kind='error'>The reports couldn&apos;t be loaded.</Notice>;
    } else if (!data?.reports.length) {
        content = (
            <p className='py-6 text-center text-sm text-ink-dim'>
                {status === 'open' ? 'No reports are waiting.' : 'No reports here.'}
            </p>
        );
    } else {
        content = (
            <>
                <ul className={classNames('border-t border-gold-hair', isFetching && 'opacity-60')}>
                    {data.reports.map((report) => (
                        <ReportRow
                            key={`${report.id}:${report.status}`}
                            report={report}
                            canManageUsers={permissions?.canManageUsers}
                        />
                    ))}
                </ul>
                {data.total > data.pageSize && (
                    <Pager page={page} total={lastPage} onChange={setPage} className='mt-4' />
                )}
            </>
        );
    }

    return (
        <AdminPage
            section='reports'
            title='Reports'
            description='Chat and players reported by other players. Open reports are oldest first.'
            actions={
                <div className='flex gap-1'>
                    {Statuses.map((option) => (
                        <Button
                            key={option.value}
                            size='sm'
                            variant={status === option.value ? 'secondary' : 'ghost'}
                            aria-pressed={status === option.value}
                            onPress={() => chooseStatus(option.value)}
                        >
                            {option.label}
                            {option.value === 'open' && data && status === 'open'
                                ? ` (${data.total})`
                                : ''}
                        </Button>
                    ))}
                </div>
            }
        >
            {content}
        </AdminPage>
    );
};

export default ReportsAdmin;
