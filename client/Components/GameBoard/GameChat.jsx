import { faClock, faCopy } from '@fortawesome/free-solid-svg-icons';
import { Tabs, toast } from '@heroui/react';
import classNames from 'classnames';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Icon from '../Icon';
import Button from '../Site/Button';
import ChatArea from '../Site/ChatArea';
import { isChatMessage } from './chatMessages';
import Messages from './Messages';
import TypingNote from './TypingNote';
import { typingStore } from './typingStore';

const filterKey = 'gameChatFilter';
const timesKey = 'gameChatTimes';
const swipeDistance = 60;

const closesUpwards = () =>
    ['narrow', 'short'].includes(document.documentElement.dataset.boardLayout) ||
    window.matchMedia('(max-width: 767px)').matches;

const scrollPositions = (root) =>
    [...root.querySelectorAll('*')]
        .filter((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)
        .map((el) => [el, el.scrollTop, el.scrollLeft]);

const useSwipeToClose = (isOpen, onClose) => {
    const start = useRef(null);
    return {
        onTouchStart: (event) => {
            const touch = event.touches[0];
            start.current =
                isOpen && event.touches.length === 1
                    ? {
                          x: touch.clientX,
                          y: touch.clientY,
                          scrolls: scrollPositions(event.currentTarget)
                      }
                    : null;
        },
        onTouchEnd: (event) => {
            const from = start.current;
            start.current = null;
            const touch = event.changedTouches[0];
            if (!from || !touch) {
                return;
            }
            const scrolled = from.scrolls.some(
                ([el, top, left]) => el.scrollTop !== top || el.scrollLeft !== left
            );
            const dx = touch.clientX - from.x;
            const dy = touch.clientY - from.y;
            const closing = closesUpwards()
                ? -dy > swipeDistance && -dy > Math.abs(dx)
                : dx > swipeDistance && dx > Math.abs(dy);
            if (closing && !scrolled) {
                onClose();
            }
        }
    };
};

// The visual viewport is what the keyboard leaves of the screen, and the browser may pan it to show the text box.
// On a phone the chat stops above the bar with its button, so that button opens and closes it.
const useVisualViewport = (drawer) => {
    useLayoutEffect(() => {
        const element = drawer.current;
        const visual = window.visualViewport;
        if (!element || !visual) {
            return;
        }
        const anchor = document.querySelector('[data-chat-anchor]');
        const fit = () => {
            const base = element.offsetParent?.getBoundingClientRect().top ?? 0;
            const top = Math.max(0, visual.offsetTop - base);
            const visualBottom = visual.offsetTop + visual.height - base;
            const bottom = anchor
                ? Math.min(visualBottom, anchor.getBoundingClientRect().top - base)
                : visualBottom;
            element.style.setProperty('--visual-top', `${top}px`);
            element.style.setProperty('--chat-height', `${Math.max(0, bottom - top)}px`);
        };
        const moves = new ResizeObserver(fit);
        [...(anchor?.parentElement?.children ?? [])].forEach((child) => moves.observe(child));
        let settling = 0;
        // The keyboard settles after the focus moves, and not every browser reports each step of it
        const fitWhileSettling = () => {
            cancelAnimationFrame(settling);
            const until = performance.now() + 1000;
            const step = () => {
                fit();
                if (performance.now() < until) {
                    settling = requestAnimationFrame(step);
                }
            };
            step();
        };
        fit();
        visual.addEventListener('resize', fit);
        visual.addEventListener('scroll', fit);
        document.addEventListener('focusin', fitWhileSettling);
        document.addEventListener('focusout', fitWhileSettling);
        return () => {
            moves.disconnect();
            cancelAnimationFrame(settling);
            visual.removeEventListener('resize', fit);
            visual.removeEventListener('scroll', fit);
            document.removeEventListener('focusin', fitWhileSettling);
            document.removeEventListener('focusout', fitWhileSettling);
        };
    }, [drawer]);
};

const savedFilter = () => {
    try {
        return localStorage.getItem(filterKey) === 'chat' ? 'chat' : 'all';
    } catch {
        return 'all';
    }
};

const savedTimes = () => {
    try {
        return localStorage.getItem(timesKey) === 'on';
    } catch {
        return false;
    }
};

const logText = (panel) =>
    [...panel.querySelectorAll('[data-log-row]')]
        .map((row) => {
            const lines = (row.querySelector('[data-log-text]') ?? row).innerText
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean);
            const text = row.hasAttribute('data-log-sender')
                ? `${lines[0]}: ${lines.slice(1).join(' ')}`
                : lines.join(' ');
            return row.dataset.time ? `${row.dataset.time} ${text}` : text;
        })
        .join('\n');

const tabClass = 'whitespace-nowrap px-3 text-sm';

const GameChat = ({
    isOpen,
    onToggle,
    messages,
    onSendChat,
    onTyping,
    muted,
    className,
    inputRef,
    onUnreadChange,
    onCardMouseOver,
    onCardMouseOut,
    onReport,
    drawerRef,
    animate = false
}) => {
    const { t } = useTranslation();
    const messagePanel = useRef(null);
    const drawer = useRef(null);
    useVisualViewport(drawer);
    const setDrawer = useCallback(
        (node) => {
            drawer.current = node;
            drawerRef?.(node);
        },
        [drawerRef]
    );
    const [filter, setFilter] = useState(savedFilter);
    const chooseFilter = (key) => {
        setFilter(key);
        try {
            localStorage.setItem(filterKey, key);
        } catch {
            // Remembering the choice is a nicety
        }
    };
    const [showTimes, setShowTimes] = useState(savedTimes);
    const toggleTimes = () => {
        setShowTimes(!showTimes);
        try {
            localStorage.setItem(timesKey, showTimes ? 'off' : 'on');
        } catch {
            // Remembering the choice is a nicety
        }
    };

    const chatCount = useMemo(() => messages.filter(isChatMessage).length, [messages]);
    const shown = useMemo(
        () => (filter === 'chat' ? messages.filter(isChatMessage) : messages),
        [messages, filter]
    );
    const shownBefore = useRef({ filter, count: shown.length });
    const switched = shownBefore.current.filter !== filter;
    const arriveFrom = animate && !switched ? shownBefore.current.count : Infinity;
    useEffect(() => {
        shownBefore.current = { filter, count: shown.length };
    }, [filter, shown.length]);

    const lastChat = useMemo(() => messages.findLast(isChatMessage), [messages]);
    // Keyed on id, as a full game state rebuilds every message object
    const lastChatId = useRef(lastChat?.id);
    useEffect(() => {
        if (!lastChat || lastChat.id === lastChatId.current) {
            return;
        }
        lastChatId.current = lastChat.id;
        const sender = Object.values(lastChat.message ?? {}).find(
            (fragment) => fragment?.argType === 'player'
        );
        if (sender) {
            typingStore.stop(sender.name);
        }
    }, [lastChat]);

    const [seen, setSeen] = useState(chatCount);
    useEffect(() => {
        if (isOpen) {
            setSeen(chatCount);
        }
    }, [isOpen, chatCount]);
    const unread = isOpen ? 0 : Math.max(0, chatCount - seen);
    useEffect(() => {
        onUnreadChange?.(unread);
    }, [unread, onUnreadChange]);

    const writeChatToClipboard = useCallback(() => {
        if (messagePanel.current && navigator.clipboard?.writeText) {
            navigator.clipboard
                .writeText(logText(messagePanel.current))
                .then(() => toast.success(t('Game log copied')))
                .catch(() => toast.danger(t('The game log could not be copied')));
        } else {
            toast.danger(t('The game log could not be copied'));
        }
    }, [t]);

    const swipe = useSwipeToClose(isOpen, onToggle);
    const placeholder = muted ? t('Spectators can’t chat in this game') : t('Chat');

    // The drawer squishes the chat rather than letting it flow off screen, so DnD-kit never auto-scrolls off screen
    return (
        <>
            <div
                aria-hidden
                className={classNames(
                    'chat-scrim absolute inset-0 z-[299] bg-[var(--chat-scrim)] transition-opacity duration-500',
                    isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
                )}
                onClick={isOpen ? onToggle : undefined}
            />
            <div
                ref={setDrawer}
                className={classNames(className, 'chat-drawer', { 'chat-open': isOpen })}
                inert={!isOpen}
            >
                <div
                    aria-hidden
                    className='chat-drawer-edge pointer-events-none absolute inset-y-0 left-0 z-[1] w-px bg-gold-hair'
                />
                <div className='chat-drawer-frame h-full w-full overflow-hidden'>
                    <div
                        className='chat-drawer-body flex h-full w-full flex-col bg-panel/90'
                        {...swipe}
                    >
                        <div className='flex h-10 shrink-0 items-center gap-2 border-b border-gold-hair px-3'>
                            <Button
                                aria-label={t('Copy the game log')}
                                title={t('Copy the game log')}
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                className='text-ink-dim'
                                onPress={writeChatToClipboard}
                            >
                                <Icon icon={faCopy} />
                            </Button>
                            <Button
                                aria-label={t('Show times')}
                                aria-pressed={showTimes}
                                title={t('Show times')}
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                className={showTimes ? 'text-gold' : 'text-ink-dim'}
                                onPress={toggleTimes}
                            >
                                <Icon icon={faClock} />
                            </Button>
                            <Tabs
                                selectedKey={filter}
                                onSelectionChange={(key) => chooseFilter(String(key))}
                                className='ml-auto'
                            >
                                <Tabs.ListContainer>
                                    <Tabs.List aria-label={t('Show')}>
                                        <Tabs.Tab id='chat' className={tabClass}>
                                            {t('Chat')}
                                            <Tabs.Indicator />
                                        </Tabs.Tab>
                                        <Tabs.Tab id='all' className={tabClass}>
                                            {t('Chat and log')}
                                            <Tabs.Indicator />
                                        </Tabs.Tab>
                                    </Tabs.List>
                                </Tabs.ListContainer>
                            </Tabs>
                        </div>
                        <ChatArea
                            ref={messagePanel}
                            classNames={{
                                wrapper: 'flex-1 min-h-0',
                                input: 'box-content min-h-8.5 justify-center border-t border-gold-hair p-0.75',
                                // iOS zooms the page in on a field whose text is under 16px
                                textarea:
                                    'min-h-8.5 py-[calc((2.125rem-1lh)/2-1.5px)] chat-drawer-textarea',
                                messages:
                                    'game-log flex flex-col gap-1.5 overflow-x-hidden px-3 py-2 text-sm'
                            }}
                            isOpen={isOpen}
                            messageCount={shown.length}
                            onSendMessage={onSendChat}
                            onTyping={muted ? undefined : onTyping}
                            status={<TypingNote className='px-3 pb-1 text-ink-faint' />}
                            isInputDisabled={muted}
                            placeholder={placeholder}
                            inputRef={inputRef}
                            glide={animate && !switched}
                        >
                            <Messages
                                messages={shown}
                                showTimes={showTimes}
                                arriveFrom={arriveFrom}
                                onCardMouseOver={onCardMouseOver}
                                onCardMouseOut={onCardMouseOut}
                                onReport={onReport}
                            />
                        </ChatArea>
                    </div>
                </div>
            </div>
        </>
    );
};

export default GameChat;
