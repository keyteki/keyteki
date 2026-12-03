import { faBars, faFlag, faRightFromBracket, faUsers } from '@fortawesome/free-solid-svg-icons';
import { Dropdown, Label, Separator } from '@heroui/react';
import classNames from 'classnames';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import Icon from '../../Icon';
import { useGameExit } from '../../Navigation/GameContextMenu';

// Tools that fit stay in the bar, most wanted first; the rest join concede and leave in the menu
const GameMenu = ({ items, after }) => {
    const { t } = useTranslation();
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const { spectating, concede, requestLeave, confirmDialog } = useGameExit();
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
    const menuButton = (
        <Dropdown.Trigger
            aria-label={t('Game menu')}
            title={t('Game menu')}
            className='flex h-[30px] items-center rounded-sm bg-transparent px-2 text-ink-dim outline-none hover:text-ink data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-gold'
        >
            <Icon icon={faBars} />
        </Dropdown.Trigger>
    );

    const inMenu = items.filter((item) => !inBar.has(item.key));
    const spectators = currentGame?.spectators ?? [];
    const run = (key) => {
        if (key === 'concede') {
            concede();
        } else if (key === 'leave') {
            requestLeave();
        } else {
            items.find((item) => item.key === key)?.run();
        }
    };
    const menuItem = (key, label, icon, className) => (
        <Dropdown.Item
            key={key}
            id={key}
            textValue={label}
            className={classNames('gap-2', className)}
        >
            <Icon icon={icon} className='w-4' />
            <Label className={className}>{label}</Label>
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
            <Dropdown>
                {menuButton}
                <Dropdown.Popover placement='top end' className='min-w-52'>
                    <Dropdown.Menu aria-label={t('Game menu')} onAction={(key) => run(String(key))}>
                        <Dropdown.Section>
                            <Dropdown.Item
                                id='spectators'
                                textValue={t('{{users}} spectators', { users: spectators.length })}
                                className='cursor-default gap-2'
                            >
                                <Icon icon={faUsers} className='w-4' />
                                <Label>
                                    {t('{{users}} spectators', { users: spectators.length })}
                                </Label>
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
            {confirmDialog}
        </div>
    );
};

export default GameMenu;
