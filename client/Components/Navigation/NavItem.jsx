import React from 'react';
import classNames from 'classnames';
import Link from './Link';

export const navItemClassName =
    'cursor-pointer font-medium text-gold transition-colors duration-200 hover:text-ink';

const NavItem = ({ className, children, path, isCurrent }) => (
    <span>
        <Link
            href={path}
            className={classNames(
                navItemClassName,
                isCurrent && 'text-ink underline decoration-gold decoration-2 underline-offset-8',
                className
            )}
        >
            {children}
        </Link>
    </span>
);

export default NavItem;
