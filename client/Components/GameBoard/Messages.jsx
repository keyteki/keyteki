import {
    faBell,
    faCircleCheck,
    faCircleExclamation,
    faCircleInfo,
    faTriangleExclamation
} from '@fortawesome/free-solid-svg-icons';
import { faFlag } from '@fortawesome/free-regular-svg-icons';
import { Button } from '@heroui/react';
import classNames from 'classnames';
import React, { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import AmberImage from '../../assets/img/amber.png';
import CardBackImage from '../../assets/img/idbacks/cardback.jpg';
import TideImage from '../../assets/img/tide/tide.png';
import { Constants } from '../../constants';
import { getRoleClass } from '../../util';
import Icon from '../Icon';
import UserAvatar from '../Site/UserAvatar';
import BotTag from '../Site/BotTag';
import CardImage from './CardImage';

const keyImage = (state, colour) =>
    new URL(`../../assets/img/${state}key${colour}.png`, import.meta.url).href;

const icon = 'inline-block h-3 w-3 align-middle object-contain';
const tokens = {
    amber: { label: 'Æmber', className: 'inline-block h-3 w-3 align-text-bottom', src: AmberImage },
    'amber.': {
        label: 'Æmber.',
        className: 'inline-block h-3 w-3 align-text-bottom',
        src: AmberImage
    },
    card: { className: 'inline-block h-4 w-3 -mt-1 align-text-bottom', src: CardBackImage },
    cards: { className: 'inline-block h-4 w-3 -mt-1 align-text-bottom', src: CardBackImage },
    tide: { className: 'inline-block h-3 w-3 align-text-bottom', src: TideImage }
};
for (const colour of ['red', 'blue', 'yellow']) {
    for (const state of ['forged', 'unforged']) {
        tokens[`${state}key${colour}`] = {
            label: `${colour} key`,
            className: icon,
            src: keyImage(state, colour)
        };
    }
}
for (const house of Constants.Houses) {
    tokens[house] = { className: 'chat-house-icon', src: Constants.HouseIconPaths[house] };
}

const alertStyles = {
    success: { icon: faCircleCheck, className: 'text-ink', iconClass: 'text-gold' },
    info: { icon: faCircleInfo, className: 'text-ink', iconClass: 'text-gold' },
    bell: {
        icon: faBell,
        panel: true,
        className: 'border-gold/60 bg-gold/15 text-gold',
        iconClass: 'text-gold'
    },
    warning: {
        icon: faTriangleExclamation,
        panel: true,
        className: 'border-warning/50 bg-warning/12 text-warning',
        iconClass: 'text-warning'
    },
    danger: {
        icon: faCircleExclamation,
        panel: true,
        className: 'border-danger/50 bg-danger/12 text-danger',
        iconClass: 'text-danger'
    }
};

const alertColours = {
    success: 'text-success',
    info: 'text-gold',
    danger: 'text-danger',
    bell: 'text-warning',
    warning: 'text-warning'
};

const dividers = ['startofturn', 'endofturn', 'phasestart'];

const isChatFragment = (fragment) => fragment?.name && fragment.argType === 'player';

const Divider = ({ isTurn, children }) => (
    <div
        className={classNames(
            'flex items-center gap-3 font-display font-semibold',
            isTurn ? 'pt-3 text-lg text-gold' : 'pt-1 text-base text-ink-dim'
        )}
    >
        <span className='h-px flex-1 bg-gold-hair' />
        <span className='first-letter:uppercase'>{children}</span>
        <span className='h-px flex-1 bg-gold-hair' />
    </div>
);

const processKeywords = (text) => {
    const parts = text.split(' ');
    return parts.flatMap((token, index) => {
        const last = index === parts.length - 1;
        const entry = tokens[token.toLowerCase()];
        if (!entry) {
            return [last ? token : `${token} `];
        }
        return [
            ` ${entry.label ?? token} `,
            <img key={`${token}-${index}`} className={entry.className} src={entry.src} alt='' />,
            last ? '' : ' '
        ];
    });
};

const MessageText = ({ message, compact, onCardMouseOver, onCardMouseOut }) => {
    const { i18n } = useTranslation();

    const format = (fragments) => {
        let index = 0;
        const parts = [];

        for (const [key, fragment] of Object.entries(fragments)) {
            if (fragment === null || fragment === undefined) {
                continue;
            }

            if (key === 'alert') {
                const text = format(fragment.message);
                if (compact) {
                    parts.push(
                        <span
                            key={index++}
                            className={classNames(
                                alertColours[fragment.type] ?? 'font-semibold text-ink',
                                { capitalize: fragment.type === 'phasestart' }
                            )}
                        >
                            {text}
                        </span>
                    );
                } else if (dividers.includes(fragment.type)) {
                    parts.push(
                        <Divider key={index++} isTurn={fragment.type === 'startofturn'}>
                            {text}
                        </Divider>
                    );
                } else if (alertStyles[fragment.type]) {
                    const style = alertStyles[fragment.type];
                    parts.push(
                        <div
                            key={index++}
                            role={fragment.type === 'danger' ? 'alert' : undefined}
                            className={classNames(
                                'flex items-start gap-1.5 font-medium',
                                { 'my-0.5 rounded-md border px-2 py-1': style.panel },
                                style.className
                            )}
                        >
                            <Icon
                                icon={style.icon}
                                className={classNames(
                                    'mt-[0.2em] shrink-0 text-[0.9em]',
                                    style.iconClass
                                )}
                            />
                            <span className='min-w-0'>{text}</span>
                        </div>
                    );
                } else {
                    parts.push(<React.Fragment key={index++}>{text}</React.Fragment>);
                }
            } else if (fragment.message) {
                parts.push(
                    <React.Fragment key={index++}>{format(fragment.message)}</React.Fragment>
                );
            } else if (fragment.link && fragment.label) {
                parts.push(
                    <a
                        key={index++}
                        href={fragment.link}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='text-gold underline'
                    >
                        {fragment.label}
                    </a>
                );
            } else if (fragment.image && fragment.label) {
                const label =
                    i18n.language !== 'en' && fragment.locale?.[i18n.language]
                        ? fragment.locale[i18n.language].name
                        : fragment.label;
                parts.push(
                    <span
                        key={index++}
                        className='cursor-pointer text-gold hover:text-ink'
                        onMouseOver={() =>
                            onCardMouseOver?.({
                                image: <CardImage card={{ ...fragment, location: 'zoom' }} />,
                                size: 'normal',
                                zoomClass: 'from-chat'
                            })
                        }
                        onMouseOut={onCardMouseOut}
                    >
                        {label}
                    </span>
                );
            } else if (isChatFragment(fragment) || fragment.argType === 'nonAvatarPlayer') {
                parts.push(
                    <span
                        key={index++}
                        className={classNames(
                            'username font-semibold',
                            getRoleClass(fragment.role)
                        )}
                    >
                        {fragment.name}
                    </span>
                );
            } else {
                parts.push(
                    <span key={index++} className='message-fragment'>
                        {processKeywords(fragment.toString())}
                    </span>
                );
            }
        }

        return parts;
    };

    return format(message);
};

const timeOf = (message) => {
    const date = message.date ? new Date(message.date) : null;
    if (!date || Number.isNaN(date.getTime())) {
        return null;
    }

    return {
        iso: date.toISOString(),
        text: date.toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        })
    };
};

const LogTime = ({ time }) => (
    <time
        dateTime={time?.iso}
        className='shrink-0 whitespace-nowrap pt-px text-xs leading-[1.2rem] text-ink-faint tabular-nums'
    >
        {time?.text}
    </time>
);

const Message = memo(function Message({
    message,
    username,
    compact,
    showTimes,
    arrive,
    onCardMouseOver,
    onCardMouseOut,
    onReport
}) {
    const { t } = useTranslation();
    // Decided once, when it first shows, so a re-render part way through never cuts the fade short
    const [arriving] = useState(arrive);
    const fragments = Object.values(message.message || {});
    const sender = fragments.find(isChatFragment);
    const hover = { onCardMouseOver, onCardMouseOut };

    if (compact) {
        return (
            <div className={classNames('wrap-break-word', { 'chat-arrive': arriving })}>
                <MessageText message={message.message} compact {...hover} />
            </div>
        );
    }

    const time = timeOf(message);
    const row = { 'data-log-row': '', 'data-time': time?.text };

    if (sender) {
        const text = fragments.slice(fragments.indexOf(sender) + 1);
        const canReport =
            onReport && username && message.id && !message.pending && sender.name !== username;

        return (
            <div
                {...row}
                data-log-sender=''
                className={classNames('group/line flex gap-2 py-1 leading-[1.2rem]', {
                    '-mx-2 bg-quiet px-2': sender.name === username,
                    'opacity-60': message.pending,
                    'chat-arrive': arriving
                })}
            >
                {showTimes && <LogTime time={time} />}
                <UserAvatar
                    username={sender.name}
                    avatar={sender.avatar}
                    size='sm'
                    className='mt-0.5 shrink-0'
                />
                <div data-log-text='' className='min-w-0 flex-1 wrap-break-word'>
                    <span
                        className={classNames(
                            'block text-sm font-semibold',
                            getRoleClass(sender.role)
                        )}
                    >
                        {sender.name}
                        <BotTag role={sender.role} iconOnly className='ms-1.5 text-xs' />
                    </span>
                    <span className='text-ink'>
                        <MessageText message={text} {...hover} />
                    </span>
                </div>
                {canReport && (
                    <Button
                        isIconOnly
                        size='sm'
                        variant='ghost'
                        aria-label={t('Report message')}
                        className='h-6 w-6 min-w-6 shrink-0 text-ink-faint focus-visible:opacity-100 group-hover/line:opacity-100 [@media(hover:hover)]:opacity-0'
                        onPress={() =>
                            onReport({
                                messageId: message.id,
                                username: sender.name,
                                text: text
                                    .filter((fragment) => typeof fragment === 'string')
                                    .join('')
                            })
                        }
                    >
                        <Icon icon={faFlag} />
                    </Button>
                )}
            </div>
        );
    }

    const rowClass = classNames('wrap-break-word leading-[1.2rem] text-ink-dim', {
        'opacity-60': message.pending,
        'chat-arrive': arriving
    });

    if (!showTimes) {
        return (
            <div {...row} data-log-text='' className={rowClass}>
                <MessageText message={message.message} {...hover} />
            </div>
        );
    }

    return (
        <div {...row} className={classNames('flex gap-2', rowClass)}>
            <LogTime time={time} />
            <div data-log-text='' className='min-w-0 flex-1'>
                <MessageText message={message.message} {...hover} />
            </div>
        </div>
    );
});

const Messages = ({
    messages,
    compact = false,
    showTimes = false,
    arriveFrom = Infinity,
    onCardMouseOver,
    onCardMouseOut,
    onReport
}) => {
    const username = useSelector((state) => state.account.user?.username);

    return (
        <>
            {messages.map((message, index) => (
                <Message
                    key={index}
                    message={message}
                    username={username}
                    compact={compact}
                    showTimes={showTimes}
                    arrive={index >= arriveFrom}
                    onCardMouseOver={onCardMouseOver}
                    onCardMouseOut={onCardMouseOut}
                    onReport={onReport}
                />
            ))}
        </>
    );
};

export default memo(Messages);
