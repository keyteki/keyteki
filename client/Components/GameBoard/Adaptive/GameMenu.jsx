import {
    faBars,
    faChevronRight,
    faDownLeftAndUpRightToCenter,
    faFlag,
    faFlagCheckered,
    faRightFromBracket,
    faUpRightAndDownLeftFromCenter,
    faUsers,
    faWrench
} from '@fortawesome/free-solid-svg-icons';
import { Description, Dropdown, Label, Separator } from '@heroui/react';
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
import { hidesNavbar } from './adaptiveScale';
import { replayEndOverlay } from './BoardOverlays';
import { SpectatorDialog, useSpectatorPreview } from './SpectatorList';

const MenuText = ({ label, description, className }) => (
    <span className='flex min-w-0 flex-col'>
        <Label className={className}>{label}</Label>
        {description && <Description>{description}</Description>}
    </span>
);

// Tools that fit stay in the bar, most wanted first; the rest join concede and leave in the menu
const GameMenu = ({ items: given, after }) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const currentGame = useSelector((state) => state.lobby.currentGame);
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

    const items = [
        ...given,
        canFullscreen() && {
            key: 'fullscreen',
            priority: 5,
            icon: full ? faDownLeftAndUpRightToCenter : faUpRightAndDownLeftFromCenter,
            label: full ? t('Leave full screen') : t('Full screen'),
            run: toggleFullscreen
        }
    ].filter(Boolean);

    const rowRef = useRef(null);
    const measureRef = useRef(null);
    const [inBar, setInBar] = useState(() => new Set(items.map((item) => item.key)));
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
            let room = row.clientWidth - (widths.__fixed ?? 0);
            const next = new Set();
            for (const item of [...items].sort((a, b) => a.priority - b.priority)) {
                if (widths[item.key] <= room) {
                    room -= widths[item.key];
                    next.add(item.key);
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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [itemsKey]);

    const barItem = (item) => (
        <div key={item.key} data-key={item.key} className='state'>
            <a
                href='#'
                title={item.label}
                aria-label={item.label}
                className={classNames('pl-1 pr-1', item.className)}
                onClick={(event) => {
                    event.preventDefault();
                    item.run(event);
                }}
            >
                <Icon icon={item.icon} />
                {item.named && <span className='tool-label ml-1'>{item.label}</span>}
            </a>
        </div>
    );

    const inMenu = items.filter((item) => !inBar.has(item.key));
    const run = (key) => {
        if (key === 'spectators') {
            setWatching(true);
        } else if (key === 'concede') {
            concede();
        } else if (key === 'leave') {
            requestLeave();
        } else if (key === 'result') {
            replayEndOverlay();
        } else {
            items.find((item) => item.key === key)?.run();
        }
    };
    const menuItem = (key, label, icon, className, description) => (
        <Dropdown.Item
            key={key}
            id={key}
            textValue={label}
            className={classNames('gap-2', className)}
        >
            <Icon icon={icon} className='w-4' />
            <MenuText label={label} description={description} className={className} />
        </Dropdown.Item>
    );

    return (
        <div ref={rowRef} className='relative flex min-w-0 flex-1 items-center justify-end'>
            <div
                ref={measureRef}
                aria-hidden
                className='pointer-events-none invisible absolute right-0 top-0 flex'
            >
                {items.map(barItem)}
                <div data-key='__fixed' className='flex'>
                    {after}
                    <span className='w-9' />
                </div>
            </div>
            {items.filter((item) => inBar.has(item.key)).map(barItem)}
            {after}
            <Dropdown
                isOpen={menuOpen}
                onOpenChange={(open) => {
                    setMenuOpen(open);
                    if (open) {
                        setSpectatorsSeen(spectators.length);
                    }
                }}
            >
                <Dropdown.Trigger
                    aria-label={t('Game menu')}
                    title={t('Game menu')}
                    className='relative flex h-[30px] items-center rounded-sm bg-transparent px-2 text-ink-dim outline-none hover:text-ink data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-gold'
                >
                    <Icon icon={faBars} />
                    {manualMode && !spectating && !inBar.has('manual') && (
                        <Icon
                            icon={faWrench}
                            title={t('Manual Mode')}
                            className='absolute left-0.5 top-0.5 text-[0.55rem] text-danger'
                        />
                    )}
                    {newSpectators && (
                        <span
                            data-spectators-changed=''
                            className='absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-warning'
                        />
                    )}
                </Dropdown.Trigger>
                <Dropdown.Popover
                    placement='top end'
                    className='min-w-56'
                    boundaryElement={(belowNavbar && navbarBounds) || undefined}
                >
                    <Dropdown.Menu aria-label={t('Game menu')} onAction={(key) => run(String(key))}>
                        <Dropdown.Section>
                            <Dropdown.Item
                                id='spectators'
                                textValue={t('{{users}} spectators', { users: spectators.length })}
                                className='gap-2'
                            >
                                <Icon icon={faUsers} className='w-4' />
                                <MenuText
                                    label={t('{{users}} spectators', { users: spectators.length })}
                                    description={spectatorNames}
                                />
                                <Icon
                                    icon={faChevronRight}
                                    className='ml-auto text-xs text-ink-faint'
                                />
                            </Dropdown.Item>
                        </Dropdown.Section>
                        {inMenu.length > 0 && <Separator />}
                        {inMenu.length > 0 && (
                            <Dropdown.Section>
                                {inMenu.map((item) =>
                                    menuItem(item.key, item.label, item.icon, item.menuClassName)
                                )}
                            </Dropdown.Section>
                        )}
                        <Separator />
                        <Dropdown.Section>
                            {[
                                currentGame?.winner &&
                                    overlays &&
                                    menuItem('result', t('Show the result'), faFlagCheckered),
                                !spectating &&
                                    !currentGame?.winner &&
                                    menuItem('concede', t('Concede'), faFlag),
                                menuItem(
                                    'leave',
                                    t('Leave Game'),
                                    faRightFromBracket,
                                    'text-danger'
                                )
                            ].filter(Boolean)}
                        </Dropdown.Section>
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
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
            />
            {confirmDialog}
        </div>
    );
};

export default GameMenu;
