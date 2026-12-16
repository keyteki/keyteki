import {
    faBars,
    faChevronRight,
    faDownLeftAndUpRightToCenter,
    faFlag,
    faTrophy,
    faRightFromBracket,
    faUpRightAndDownLeftFromCenter,
    faUsers,
    faWrench
} from '@fortawesome/free-solid-svg-icons';
import { faFlag as faFlagOutline } from '@fortawesome/free-regular-svg-icons';
import { Description, Dropdown, Label, Popover, Separator } from '@heroui/react';
import classNames from 'classnames';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import {
    boardNavbarStore,
    navbarMenuOpen,
    useBoardLayoutMode,
    useBoardNavbar
} from '../../../boardLayoutStore';
import { canFullscreen, toggleFullscreen, useFullscreen } from '../../../fullscreen';
import { useOverlays } from '../../../hud';
import { gameSendMessage } from '../../../redux/socketActions';
import Icon from '../../Icon';
import { useGameExit } from '../../Navigation/GameContextMenu';
import Button from '../../Site/Button';
import { hidesNavbar } from './adaptiveScale';
import { replayEndOverlay } from './BoardOverlays';
import { SpectatorDialog, SpectatorList, useSpectatorPreview } from './SpectatorList';
import ReportDialog from '../../Reports/ReportDialog';

const MenuText = ({ label, description }) => (
    <span className='flex min-w-0 flex-col'>
        <Label>{label}</Label>
        {description && <Description>{description}</Description>}
    </span>
);

const priority = [
    'settings',
    'result',
    'leave',
    'manual',
    'concede',
    'spectators',
    'mute',
    'shortcuts',
    'fullscreen'
];
const groupOrder = ['result', 'watch', 'tools', 'out'];
const menuButtonWidth = 36;
const groupGapWidth = 9;

const GroupGap = () => (
    <span aria-hidden className='mx-1 my-2 w-px shrink-0 self-stretch bg-ink/10' />
);

const byGroup = (list) =>
    groupOrder
        .map((group) => ({ group, items: list.filter((item) => item.group === group) }))
        .filter(({ items }) => items.length > 0);

const GameMenu = ({ items: given, after }) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const username = useSelector((state) => state.account.user?.username);
    const [reportTarget, setReportTarget] = useState();
    const reportPlayer = (name) =>
        setReportTarget({ source: 'user', username: name, inGame: true });
    const opponent = Object.keys(currentGame?.players ?? {}).find((name) => name !== username);
    const { spectating, concede, requestLeave, confirmDialog } = useGameExit();
    const full = useFullscreen();
    const belowNavbar = hidesNavbar(useBoardLayoutMode());
    const [navbarBounds, setNavbarBounds] = useState(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [watching, setWatching] = useState(false);
    const navMenu = navbarMenuOpen(useBoardNavbar());
    const spectators = currentGame?.spectators ?? [];
    const [spectatorsSeen, setSpectatorsSeen] = useState(spectators.length);
    const newSpectators = !spectating && spectators.length !== spectatorsSeen;
    const spectatorNames = useSpectatorPreview(spectators);
    const muted = !!currentGame?.muteSpectators;
    const manualMode = !!currentGame?.manualMode;
    const overlays = useOverlays();

    useEffect(() => {
        boardNavbarStore.set('gameMenu', menuOpen);
    }, [menuOpen]);
    useEffect(() => () => boardNavbarStore.set('gameMenu', false), []);
    useEffect(() => {
        if (navMenu) {
            setMenuOpen(false);
        }
    }, [navMenu]);

    const spectatorsLabel = t('{{users}} spectators', { users: spectators.length });
    const items = [
        currentGame?.winner &&
            overlays && {
                key: 'result',
                group: 'result',
                icon: faTrophy,
                label: t('Show the result'),
                tone: 'text-warning',
                named: true,
                run: replayEndOverlay
            },
        {
            key: 'spectators',
            group: 'watch',
            icon: faUsers,
            label: spectatorsLabel,
            description: spectatorNames,
            tone: newSpectators ? 'text-warning' : undefined,
            run: () => setSpectatorsSeen(spectators.length),
            barOnly: true
        },
        ...given,
        !spectating &&
            opponent && {
                key: 'report',
                group: 'tools',
                icon: faFlagOutline,
                label: t('Report {{name}}', { name: opponent }),
                menuOnly: true,
                run: () => reportPlayer(opponent)
            },
        belowNavbar &&
            canFullscreen() && {
                key: 'fullscreen',
                group: 'tools',
                icon: full ? faDownLeftAndUpRightToCenter : faUpRightAndDownLeftFromCenter,
                label: full ? t('Leave full screen') : t('Full screen'),
                run: toggleFullscreen
            },
        !spectating &&
            !currentGame?.winner && {
                key: 'concede',
                group: 'out',
                icon: faFlag,
                label: t('Concede'),
                named: true,
                leaving: true,
                run: concede
            },
        {
            key: 'leave',
            group: 'out',
            icon: faRightFromBracket,
            label: t('Leave Game'),
            short: t('Leave'),
            named: true,
            danger: true,
            leaving: true,
            run: requestLeave
        }
    ].filter(Boolean);

    const rowRef = useRef(null);
    const measureRef = useRef(null);
    const muteItem = items.find((item) => item.key === 'mute');
    const fitting = items.filter((item) => item !== muteItem && !item.menuOnly);
    const [inBar, setInBar] = useState(() => new Set());
    const itemsKey = items.map((item) => `${item.key}:${item.label}`).join('|');

    useLayoutEffect(() => {
        const row = rowRef.current;
        const measure = measureRef.current;
        if (!row || !measure) {
            return;
        }
        const fit = () => {
            const widths = Object.fromEntries(
                [...measure.children].map((child) => [child.dataset.key, child.offsetWidth])
            );
            const widthOf = (item) => widths[item.key] ?? Infinity;
            const room = row.clientWidth - (widths.__after ?? 0);
            const groups = new Set(fitting.map((item) => item.group)).size;
            const total = fitting.reduce(
                (sum, item) => sum + widthOf(item),
                (groups - 1) * groupGapWidth
            );
            let next;
            if (total <= room) {
                next = new Set(fitting.map((item) => item.key));
            } else {
                next = new Set();
                // Manual mode left out of the bar while on still shows as a wrench beside the menu
                const wrench =
                    manualMode && fitting.some((item) => item.key === 'manual')
                        ? menuButtonWidth
                        : 0;
                let used = menuButtonWidth + wrench + groups * groupGapWidth;
                for (const key of priority) {
                    const item = fitting.find((entry) => entry.key === key);
                    const width = widthOf(item ?? {}) - (key === 'manual' ? wrench : 0);
                    if (item && used + width <= room) {
                        used += width;
                        next.add(key);
                    }
                }
            }
            setInBar((current) =>
                current.size === next.size && [...next].every((key) => current.has(key))
                    ? current
                    : next
            );
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(row);
        return () => observer.disconnect();
        // eslint-disable-next-line @eslint-react/exhaustive-deps
    }, [itemsKey, manualMode]);

    const barButton = (item, measure = false) => {
        const button = (
            <Button
                key={item.key}
                data-key={item.key}
                size='sm'
                variant='ghost'
                title={item.description ? `${item.label}: ${item.description}` : item.label}
                aria-label={item.label}
                className={classNames(
                    'relative h-full shrink-0 overflow-visible rounded-none',
                    item.named ? 'min-w-0 gap-1.5 px-2.5 text-sm' : 'min-w-9 gap-1 px-2',
                    item.danger ? 'text-danger' : item.tone
                )}
                onPress={item.key === 'spectators' ? undefined : item.run}
            >
                <Icon icon={item.icon} className='text-base' />
                {item.named && (item.short ?? item.label)}
                {item.key === 'spectators' && (
                    <span className='text-xs font-semibold tabular-nums'>{spectators.length}</span>
                )}
                {item.key === 'spectators' && newSpectators && (
                    <span
                        data-spectators-changed=''
                        className='absolute right-0.5 top-1 h-2 w-2 rounded-full bg-warning'
                    />
                )}
            </Button>
        );
        if (measure || item.key !== 'spectators') {
            return button;
        }
        return (
            <Popover key={item.key} onOpenChange={(open) => open && item.run()}>
                {button}
                <Popover.Content
                    placement='top'
                    offset={6}
                    className='border border-gold-line bg-panel/95 p-2'
                >
                    <Popover.Dialog aria-label={t('Spectators')}>
                        <div className='flex max-h-60 min-w-40 flex-col gap-1.5'>
                            <div className='flex items-center gap-2 font-display text-sm font-semibold text-gold'>
                                <Icon icon={faUsers} className='w-4' />
                                {spectatorsLabel}
                            </div>
                            <SpectatorList spectators={spectators} onReport={reportPlayer} />
                            {muteItem && (
                                <Button
                                    size='sm'
                                    variant='tertiary'
                                    className='self-start'
                                    onPress={muteItem.run}
                                >
                                    <Icon icon={muteItem.icon} />
                                    {muteItem.label}
                                </Button>
                            )}
                        </div>
                    </Popover.Dialog>
                </Popover.Content>
            </Popover>
        );
    };

    const bar = fitting.filter((item) => inBar.has(item.key));
    const inMenu = items.filter(
        (item) =>
            !inBar.has(item.key) && !item.barOnly && (item !== muteItem || !inBar.has('spectators'))
    );
    const tools = inMenu.filter((item) => !item.leaving && item.key !== 'result');
    const ways = inMenu.filter((item) => item.leaving || item.key === 'result');
    const showMenu = inMenu.length > 0 || !inBar.has('spectators');
    useEffect(() => {
        if (!showMenu) {
            setMenuOpen(false);
        }
    }, [showMenu]);
    const run = (key) => {
        if (key === 'spectators-status') {
            setWatching(true);
        } else {
            items.find((item) => item.key === key)?.run();
        }
    };
    const menuItem = (item) => (
        <Dropdown.Item
            key={item.key}
            id={item.key}
            textValue={item.label}
            variant={item.danger ? 'danger' : undefined}
            className={classNames('gap-2', item.danger ? 'text-danger' : item.tone)}
        >
            <Icon icon={item.icon} className='w-4' />
            <MenuText label={item.label} description={item.description} />
        </Dropdown.Item>
    );

    return (
        <div
            ref={rowRef}
            className='relative flex min-w-0 flex-1 items-stretch justify-end self-stretch'
        >
            <div
                ref={measureRef}
                aria-hidden
                className='pointer-events-none invisible absolute right-0 top-0 flex h-full'
            >
                {fitting.map((item) => barButton(item, true))}
                <div data-key='__after' className='flex'>
                    {after}
                </div>
            </div>
            {byGroup(bar).map(({ group, items: grouped }, index) => (
                <React.Fragment key={group}>
                    {index > 0 && <GroupGap />}
                    {grouped.map((item) => barButton(item))}
                </React.Fragment>
            ))}
            {bar.length > 0 && showMenu && <GroupGap />}
            {manualMode && !spectating && !inBar.has('manual') && (
                <Button
                    isIconOnly
                    size='sm'
                    variant='ghost'
                    className='h-full w-9 min-w-7 rounded-none text-danger'
                    title={t('Manual Mode')}
                    onPress={() => run('manual')}
                >
                    <Icon icon={faWrench} className='text-base' />
                </Button>
            )}
            {showMenu && (
                <Dropdown
                    isOpen={menuOpen}
                    onOpenChange={(open) => {
                        setMenuOpen(open);
                        if (open) {
                            setSpectatorsSeen(spectators.length);
                        }
                    }}
                >
                    <Button
                        isIconOnly
                        size='sm'
                        variant='ghost'
                        className='relative h-full w-9 min-w-7 overflow-visible rounded-none'
                        title={t('Game menu')}
                    >
                        <Icon icon={faBars} className='text-base' />
                        {newSpectators && !inBar.has('spectators') && (
                            <span
                                data-spectators-changed=''
                                className='absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-warning'
                            />
                        )}
                    </Button>
                    <Dropdown.Popover
                        placement='top end'
                        className='min-w-56'
                        boundaryElement={(belowNavbar && navbarBounds) || undefined}
                    >
                        <Dropdown.Menu
                            aria-label={t('Game menu')}
                            onAction={(key) => run(String(key))}
                        >
                            <Dropdown.Section>
                                <Dropdown.Item
                                    id='spectators-status'
                                    textValue={spectatorsLabel}
                                    className={classNames('gap-2', {
                                        'text-warning': newSpectators
                                    })}
                                >
                                    <Icon icon={faUsers} className='w-4' />
                                    <MenuText
                                        label={spectatorsLabel}
                                        description={spectatorNames}
                                    />
                                    <Icon
                                        icon={faChevronRight}
                                        className='ml-auto text-xs text-ink-faint'
                                    />
                                </Dropdown.Item>
                            </Dropdown.Section>
                            {[tools, ways]
                                .filter((list) => list.length > 0)
                                .flatMap((list) => [
                                    <Separator key={`${list[0].key}-separator`} />,
                                    <Dropdown.Section key={`${list[0].key}-section`}>
                                        {list.map(menuItem)}
                                    </Dropdown.Section>
                                ])}
                        </Dropdown.Menu>
                    </Dropdown.Popover>
                </Dropdown>
            )}
            {after}
            {belowNavbar &&
                createPortal(
                    <div
                        ref={setNavbarBounds}
                        aria-hidden
                        className='pointer-events-none invisible fixed inset-x-0 bottom-0 top-[calc(3rem+env(safe-area-inset-top))]'
                    />,
                    document.body
                )}
            <SpectatorDialog
                isOpen={watching}
                onOpenChange={setWatching}
                spectators={spectators}
                muted={muted}
                onToggleMute={
                    spectating ? undefined : () => dispatch(gameSendMessage('toggleMuteSpectators'))
                }
                onReport={reportPlayer}
            />
            {reportTarget && (
                <ReportDialog target={reportTarget} onClose={() => setReportTarget(undefined)} />
            )}
            {confirmDialog}
        </div>
    );
};

export default GameMenu;
