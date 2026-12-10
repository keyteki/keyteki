import classNames from 'classnames';
import React from 'react';

import { navbarMenuOpen, useBoardNavbar } from '../../boardLayoutStore';
import Navigation from './Navigation';

const BoardNavBar = ({ user }) => {
    const open = useBoardNavbar();
    const shown = open.gameMenu || navbarMenuOpen(open);

    return (
        <div
            data-board-navbar=''
            // Usable while the game menu (a modal) is open, rather than a tap outside it. Always set, as react-aria
            // reads it as the menu opens, before the navbar shows.
            data-react-aria-top-layer=''
            aria-hidden={!shown}
            inert={!shown}
            className={classNames(
                'fixed inset-x-0 top-0 z-[1500] bg-panel pt-[env(safe-area-inset-top)] transition-[translate,box-shadow] duration-300 ease-in-out motion-reduce:transition-none',
                shown ? 'translate-y-0 shadow-[0_4px_16px_rgba(0,0,0,0.6)]' : '-translate-y-full'
            )}
        >
            <Navigation user={user} overBoard />
        </div>
    );
};

export default BoardNavBar;
