import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { faBars, faXmark } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import { RightMenu, ProfileMenu, LeftMenu, ReportsPath } from '../../menus';
import LanguageSelector from './LanguageSelector';
import ProfileDropdown from './ProfileDropdown';
import ServerStatus from './ServerStatus';
import { boardNavbarStore, useBoardLayoutMode } from '../../boardLayoutStore';
import FullscreenButton from './FullscreenButton';
import GameContextMenu from './GameContextMenu';
import Link from './Link';
import NavItem from './NavItem';
import NavDropdown from './NavDropdown';

import HeaderIcon from '../../assets/img/main_header_logo.png';
import HeaderIconLight from '../../assets/img/main_header_logo_light.png';
import SmallHeaderIcon from '../../assets/img/tco_white.svg';
import SmallHeaderLight from '../../assets/img/tco_black.svg';

const Logo = ({ small }) => (
    <>
        <img
            src={small ? SmallHeaderIcon : HeaderIcon}
            className='h-8 light:hidden'
            alt='The Crucible Online'
        />
        <img
            src={small ? SmallHeaderLight : HeaderIconLight}
            className='h-8 dark:hidden'
            alt='The Crucible Online'
        />
    </>
);

const Navigation = ({ user, overBoard = false }) => {
    const { t } = useTranslation();
    const location = useLocation();
    const navigate = useNavigate();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const games = useSelector((state) => state.lobby.games);
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const lobby = useSelector((state) => state.lobby);
    const game = useSelector((state) => state.games);
    const reportCount = useSelector((state) => state.lobby.reportCount);
    const countOf = (menuItem) =>
        menuItem.path === ReportsPath && user?.permissions?.canModerateChat ? reportCount : 0;
    const withCount = (title, count) => (count > 0 ? `${title} (${count})` : title);

    useEffect(() => {
        setIsMenuOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!overBoard) {
            return;
        }
        boardNavbarStore.set('navMenu', isMenuOpen);
        return () => boardNavbarStore.set('navMenu', false);
    }, [overBoard, isMenuOpen]);

    const boardHasMenu = !!useBoardLayoutMode();
    const contextMenu = (mobile) => !boardHasMenu && <GameContextMenu mobile={mobile} />;

    const isCurrent = (path) =>
        !!path && (location.pathname === path || location.pathname.startsWith(`${path}/`));

    const visible = (menuItems) =>
        menuItems.filter(
            (menuItem) =>
                !(user && menuItem.showOnlyWhenLoggedOut) &&
                !(!user && menuItem.showOnlyWhenLoggedIn) &&
                (!menuItem.permission || user?.permissions?.[menuItem.permission])
        );

    const renderMenuItems = (menuItems) =>
        visible(menuItems).map((menuItem) => {
            const children = menuItem.childItems && visible(menuItem.childItems);

            if (children) {
                return children.length > 0 ? (
                    <NavDropdown
                        key={menuItem.title}
                        title={withCount(
                            t(menuItem.title),
                            children.reduce((sum, child) => sum + countOf(child), 0)
                        )}
                        isCurrent={children.some((child) => isCurrent(child.path))}
                        items={children.map((child) => ({
                            key: child.path,
                            label: withCount(t(child.title), countOf(child)),
                            isCurrent: isCurrent(child.path)
                        }))}
                        onAction={navigate}
                    />
                ) : null;
            }

            return (
                <NavItem
                    key={menuItem.path}
                    path={menuItem.path}
                    isCurrent={isCurrent(menuItem.path)}
                >
                    {t(menuItem.title)}
                </NavItem>
            );
        });

    const gameStarted = !!currentGame?.started;
    const numGames = !gameStarted && (
        <span className='whitespace-nowrap font-medium text-ink'>{t(`${games.length} Games`)}</span>
    );
    const serverStatus = gameStarted ? (
        <ServerStatus
            connected={game.connected}
            connecting={game.connecting}
            serverType='Game server'
            responseTime={game.responseTime}
        />
    ) : (
        <ServerStatus
            connected={lobby.connected}
            connecting={lobby.connecting}
            serverType='Lobby'
            responseTime={lobby.responseTime}
        />
    );

    return (
        <header className='relative z-30 h-12 border-b border-edge bg-panel'>
            <div className='flex h-full items-center gap-4 px-4 lg:hidden'>
                <button
                    type='button'
                    aria-label={isMenuOpen ? t('Close menu') : t('Open menu')}
                    aria-expanded={isMenuOpen}
                    className='text-xl text-ink'
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                >
                    <Icon icon={isMenuOpen ? faXmark : faBars} />
                </button>
                <Link href='/' className='mx-auto'>
                    <Logo small />
                </Link>
                <div className='flex items-center gap-4'>
                    {renderMenuItems(RightMenu)}
                    <FullscreenButton />
                    <ProfileDropdown menu={ProfileMenu} user={user} />
                </div>
            </div>

            <div className='hidden h-full items-center gap-4 px-6 lg:grid lg:grid-cols-[1fr_auto_1fr]'>
                <nav aria-label={t('Main')} className='flex items-center gap-5'>
                    {renderMenuItems(LeftMenu)}
                </nav>
                <Link href='/'>
                    <Logo small={gameStarted} />
                </Link>
                <div className='flex items-center justify-end gap-5'>
                    {contextMenu(false)}
                    {numGames}
                    {serverStatus}
                    {renderMenuItems(RightMenu)}
                    <LanguageSelector />
                    <FullscreenButton />
                    <ProfileDropdown menu={ProfileMenu} user={user} />
                </div>
            </div>

            {isMenuOpen && (
                <nav
                    aria-label={t('Main')}
                    className='absolute inset-x-0 top-12 flex max-h-[calc(100dvh-3rem-env(safe-area-inset-top))] flex-col items-start gap-4 overflow-y-auto border-b border-gold-line bg-panel px-6 py-5 text-lg lg:hidden'
                >
                    {renderMenuItems(LeftMenu)}
                    {contextMenu(true)}
                    <div className='flex items-center gap-5 text-base'>
                        {numGames}
                        {serverStatus}
                        <LanguageSelector />
                    </div>
                </nav>
            )}
        </header>
    );
};

export default Navigation;
