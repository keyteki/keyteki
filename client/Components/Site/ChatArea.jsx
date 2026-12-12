import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import { faArrowDown } from '@fortawesome/free-solid-svg-icons';
import Icon from '../Icon';
import { TextAreaField } from './Field';

const glideDuration = 150;
const scrollTolerance = 25;

const mentionAt = (value, caret) => {
    const match = value.slice(0, caret).match(/(^|\s)@([A-Za-z0-9_-]*)$/);

    return match ? { start: caret - match[2].length - 1, query: match[2] } : null;
};

const ChatArea = forwardRef(function ChatArea(
    {
        className,
        classNames: classNamesProp,
        children,
        isOpen = true,
        messageCount,
        noMessagesLabel,
        onSendMessage,
        isInputDisabled,
        placeholder,
        maxInputLength,
        mentionNames,
        onUnreadMessagesChange = () => {},
        onTyping,
        status,
        inputRef: inputRefProp,
        glide = false
    },
    ref
) {
    const { t } = useTranslation();
    const localMessageRef = useRef(null);
    const messagesRef = ref || localMessageRef;
    const localInputRef = useRef(null);
    const inputRef = inputRefProp || localInputRef;

    const [isAnchored, setIsAnchored] = useState(true);
    const [message, setMessage] = useState('');
    const [caret, setCaret] = useState(0);
    const [activeSuggestion, setActiveSuggestion] = useState(0);
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [lastMessageCount, setLastMessageCount] = useState(0);

    const glideFrame = useRef(0);
    const wasOpen = useRef(isOpen);
    useEffect(() => () => cancelAnimationFrame(glideFrame.current), []);
    const scrollToBottom = useCallback(
        (smoothly) => {
            const el = messagesRef.current;
            if (!el || glideFrame.current) {
                return;
            }
            if (!smoothly || document.documentElement.dataset.motion === 'off') {
                el.scrollTop = el.scrollHeight;
                return;
            }
            const from = el.scrollTop;
            const start = performance.now();
            const step = (now) => {
                const progress = Math.min(1, (now - start) / glideDuration);
                const target = el.scrollHeight - el.clientHeight;
                el.scrollTop = from + (target - from) * (1 - (1 - progress) ** 3);
                glideFrame.current = progress < 1 ? requestAnimationFrame(step) : 0;
            };
            glideFrame.current = requestAnimationFrame(step);
        },
        [messagesRef]
    );

    const onScroll = useCallback(() => {
        if (messagesRef.current && !glideFrame.current) {
            const { scrollTop, scrollHeight, clientHeight } = messagesRef.current;
            const isAtBottom = scrollTop + clientHeight >= scrollHeight - scrollTolerance;
            if (isAtBottom !== isAnchored) {
                setIsAnchored(isAtBottom);
            }
        }
    }, [isAnchored, messagesRef]);

    useEffect(() => {
        const unread = messageCount - lastMessageCount;
        const arrivedWhileOpen = wasOpen.current && unread > 0 && lastMessageCount > 0;
        wasOpen.current = isOpen;
        if (isOpen && isAnchored) {
            scrollToBottom(glide && arrivedWhileOpen);
            setLastMessageCount(messageCount);
            setUnreadMessages(0);
            onUnreadMessagesChange(0);
        } else {
            setUnreadMessages(unread);
            onUnreadMessagesChange(unread);
        }
    }, [
        isOpen,
        isAnchored,
        lastMessageCount,
        messageCount,
        glide,
        scrollToBottom,
        onUnreadMessagesChange
    ]);

    useEffect(() => {
        if (messagesRef.current) {
            const resizeObserver = new ResizeObserver(() => {
                if (isAnchored) {
                    scrollToBottom(false);
                }
            });
            resizeObserver.observe(messagesRef.current);
            return () => resizeObserver.disconnect();
        }
    }, [isAnchored, messagesRef, scrollToBottom]);

    const mention = mentionNames ? mentionAt(message, caret) : null;
    const suggestions = mention
        ? mentionNames
              .filter((name) => name.toLowerCase().startsWith(mention.query.toLowerCase()))
              .slice(0, 8)
        : [];

    const applySuggestion = (name) => {
        const prefix = `${message.slice(0, mention.start)}@${name} `;
        const next = `${prefix}${message.slice(caret)}`.substring(0, maxInputLength);
        setMessage(next);
        setCaret(prefix.length);
        setActiveSuggestion(0);
        requestAnimationFrame(() => {
            inputRef.current?.focus();
            inputRef.current?.setSelectionRange(prefix.length, prefix.length);
        });
    };

    const onKeyDown = (event) => {
        if (suggestions.length > 0) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setActiveSuggestion(
                    (index) => (index + step + suggestions.length) % suggestions.length
                );
                return;
            }

            if ((event.key === 'Enter' || event.key === 'Tab') && suggestions[activeSuggestion]) {
                event.preventDefault();
                applySuggestion(suggestions[activeSuggestion]);
                return;
            }
        }

        if (event.key === 'Escape') {
            event.currentTarget.blur();
            return;
        }

        if (event.key === 'Enter') {
            event.preventDefault();
            if (message !== '') {
                onSendMessage(message);
                setMessage('');
                setActiveSuggestion(0);
            }
        }
    };

    const onValueChange = (value) => {
        if (value.trim()) {
            onTyping?.();
        }
        setMessage(value);
        setCaret(inputRef.current?.selectionStart ?? value.length);
    };

    return (
        <div className={classNames('flex flex-col', className, classNamesProp?.wrapper)}>
            <div
                className={classNames('flex-1 overflow-y-auto', classNamesProp?.messages)}
                ref={messagesRef}
                onScroll={onScroll}
            >
                {messageCount > 0 ? children : noMessagesLabel}
            </div>
            <div className='relative'>
                {suggestions.length > 0 ? (
                    <ul
                        role='listbox'
                        aria-label={t('People online')}
                        className='absolute bottom-full left-0 right-0 z-20 mb-1 border border-gold-line bg-panel p-1'
                    >
                        {suggestions.map((name, index) => (
                            <li
                                key={name}
                                role='option'
                                aria-selected={index === activeSuggestion}
                                className={classNames(
                                    'cursor-pointer px-2 py-1 text-sm',
                                    index === activeSuggestion
                                        ? 'bg-action-wash text-ink'
                                        : 'text-ink-dim hover:bg-quiet'
                                )}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => applySuggestion(name)}
                            >
                                @{name}
                            </li>
                        ))}
                    </ul>
                ) : (
                    !isAnchored &&
                    messageCount > 0 && (
                        <button
                            type='button'
                            onClick={() => setIsAnchored(true)}
                            className='absolute bottom-full left-1/2 z-10 mb-2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-gold-line bg-panel px-3 py-1 text-xs text-ink shadow-[0_6px_16px_var(--frame-shadow)] hover:border-gold'
                        >
                            <Icon icon={faArrowDown} className='text-[0.7rem] text-gold' />
                            {unreadMessages === 1
                                ? t('1 new message')
                                : unreadMessages > 0
                                  ? t('{{count}} new messages', { count: unreadMessages })
                                  : t('Jump to latest')}
                        </button>
                    )
                )}
                {status}
                <TextAreaField
                    className={
                        typeof classNamesProp?.input === 'string' ? classNamesProp.input : undefined
                    }
                    inputClassName={classNames(
                        'max-h-40 resize-none field-sizing-content',
                        classNamesProp?.textarea ?? 'min-h-10'
                    )}
                    aria-label={placeholder || t('Message')}
                    ref={inputRef}
                    onKeyDown={onKeyDown}
                    onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
                    onValueChange={onValueChange}
                    maxLength={maxInputLength}
                    placeholder={placeholder}
                    isDisabled={isInputDisabled}
                    value={message}
                    minRows={1}
                />
            </div>
        </div>
    );
});

export default ChatArea;
