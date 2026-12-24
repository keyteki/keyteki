import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import classNames from 'classnames';
import { Button } from '@heroui/react';
import { faFlag } from '@fortawesome/free-regular-svg-icons';
import { faTimes } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import ChatArea from '../Site/ChatArea';
import UserAvatar from '../Site/UserAvatar';
import { getMessageWithLinks, getRoleClass } from '../../util';

const GroupMinutes = 5;

const RoleLabels = {
    bot: 'AI bot',
    admin: 'Admin',
    contributor: 'Contributor',
    supporter: 'Supporter',
    winner: 'Winner',
    previouswinner: 'Past winner'
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LobbyChat = ({
    messages,
    username,
    isModerator,
    onlineNames,
    onSendMessage,
    onRemoveMessageClick,
    onReportMessageClick
}) => {
    const { t } = useTranslation();

    const groups = useMemo(() => {
        const today = moment();
        const yesterday = moment().subtract(1, 'day');
        const dayLabel = (time) => {
            if (today.isSame(time, 'day')) {
                return t('Today');
            }

            if (yesterday.isSame(time, 'day')) {
                return t('Yesterday');
            }

            return moment(time).format(today.isSame(time, 'year') ? 'D MMMM' : 'D MMMM YYYY');
        };

        const result = [];
        for (const message of messages) {
            if (!message.user) {
                continue;
            }

            const last = result[result.length - 1];
            const lastMessage = last?.messages[last.messages.length - 1];
            const sameDay = lastMessage && moment(lastMessage.time).isSame(message.time, 'day');
            if (
                last &&
                sameDay &&
                last.user.username === message.user.username &&
                moment(message.time).diff(lastMessage.time, 'minutes') < GroupMinutes
            ) {
                last.messages.push(message);
            } else {
                result.push({
                    user: message.user,
                    day: sameDay ? null : dayLabel(message.time),
                    messages: [message]
                });
            }
        }

        return result;
    }, [messages, t]);

    const mention = username
        ? new RegExp(`(^|[^A-Za-z0-9_-])@${escapeRegex(username)}(?![A-Za-z0-9_-])`, 'i')
        : null;

    const renderLine = (message, isFirst) => {
        const isMention =
            !message.deleted &&
            mention &&
            message.user.username !== username &&
            mention.test(message.message);
        let messageText;

        if (message.deleted) {
            const removedBy = message.deletedBy
                ? t('Removed by {{name}}', { name: message.deletedBy })
                : t('Removed by a moderator');
            messageText =
                isModerator && message.message ? (
                    <>
                        <span className='line-through'>{message.message}</span>{' '}
                        <span className='italic text-ink-faint'>({removedBy})</span>
                    </>
                ) : (
                    <span className='italic text-ink-faint'>{removedBy}</span>
                );
        } else {
            messageText = getMessageWithLinks(message.message);
        }

        const canReport =
            username && message.id && message.user.username !== username && !message.deleted;

        return (
            <div
                key={message.id ?? message.time}
                className={classNames(
                    'group/line relative flex gap-2 py-px pr-1 text-sm leading-relaxed',
                    isMention ? '-mx-1.5 bg-action-wash px-1.5 text-ink' : 'text-ink/90'
                )}
            >
                {!isFirst && (
                    <time
                        dateTime={moment(message.time).toISOString()}
                        className='absolute -left-11 top-px w-8 text-right text-[0.6875rem] leading-relaxed tabular-nums text-ink-faint opacity-0 group-hover/line:opacity-100'
                    >
                        {moment(message.time).format('H:mm')}
                    </time>
                )}
                <span className='min-w-0 wrap-anywhere'>{messageText}</span>
                <span className='ms-auto flex shrink-0 focus-within:opacity-100 group-hover/line:opacity-100 [@media(hover:hover)]:opacity-0'>
                    {canReport && (
                        <Button
                            isIconOnly
                            size='sm'
                            variant='ghost'
                            aria-label={t('Report message')}
                            className='h-6 w-6 min-w-6 text-ink-faint'
                            onPress={() => onReportMessageClick(message)}
                        >
                            <Icon icon={faFlag} />
                        </Button>
                    )}
                    {isModerator && !message.deleted && (
                        <Button
                            isIconOnly
                            size='sm'
                            variant='ghost'
                            aria-label={t('Remove message')}
                            className='h-6 w-6 min-w-6 text-danger'
                            onPress={() => onRemoveMessageClick(message.id)}
                        >
                            <Icon icon={faTimes} />
                        </Button>
                    )}
                </span>
            </div>
        );
    };

    return (
        <ChatArea
            className='min-h-0 flex-1'
            classNames={{ messages: 'flex flex-col gap-3 overflow-x-hidden px-2 pb-3' }}
            messageCount={messages.length}
            noMessagesLabel={
                <p className='py-6 text-center text-sm text-ink-dim'>
                    {t('No messages yet. Say hello.')}
                </p>
            }
            onSendMessage={onSendMessage}
            isInputDisabled={!username}
            placeholder={username ? t('Send a message') : t('Log in to chat')}
            maxInputLength={512}
            mentionNames={onlineNames}
        >
            {groups.map((group) => {
                const role = group.user.role?.toLowerCase();
                const first = group.messages[0];

                return (
                    <React.Fragment key={first.id ?? `${group.user.username}${first.time}`}>
                        {group.day && (
                            <div
                                role='separator'
                                className='flex items-center gap-3 pt-1 font-display text-xs font-semibold text-gold'
                            >
                                <span className='h-px flex-1 bg-gold-hair' />
                                {group.day}
                                <span className='h-px flex-1 bg-gold-hair' />
                            </div>
                        )}
                        <div
                            className={classNames(
                                'flex gap-3',
                                group.user.username === username && '-mx-2 bg-well px-2 py-1.5'
                            )}
                        >
                            <UserAvatar
                                username={group.user.username}
                                avatar={group.user.avatar}
                                size='sm'
                            />
                            <div className='min-w-0 flex-1'>
                                <div className='flex items-baseline gap-2'>
                                    <span className={getRoleClass(role)}>
                                        {group.user.username}
                                    </span>
                                    {RoleLabels[role] && (
                                        <span className='text-xs text-ink-faint'>
                                            {t(RoleLabels[role])}
                                        </span>
                                    )}
                                    <time
                                        dateTime={moment(first.time).toISOString()}
                                        className='text-xs tabular-nums text-ink-faint'
                                    >
                                        {moment(first.time).format('H:mm')}
                                    </time>
                                </div>
                                {group.messages.map((message, index) =>
                                    renderLine(message, index === 0)
                                )}
                            </div>
                        </div>
                    </React.Fragment>
                );
            })}
        </ChatArea>
    );
};

export default LobbyChat;
