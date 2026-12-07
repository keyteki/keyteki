import React from 'react';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faCheck,
    faCircleInfo,
    faExclamation,
    faTriangleExclamation
} from '@fortawesome/free-solid-svg-icons';

const kinds = {
    info: { icon: faCircleInfo, className: 'text-gold' },
    success: { icon: faCheck, className: 'text-gold' },
    warning: { icon: faTriangleExclamation, className: 'text-warning' },
    error: { icon: faExclamation, className: 'text-danger' }
};

const Notice = ({ kind = 'info', title, isBoxed, className, children }) => {
    const { icon, className: iconClassName } = kinds[kind] || kinds.info;

    return (
        <div
            role={kind === 'error' ? 'alert' : 'status'}
            className={classNames(
                'flex items-center gap-3.5 text-sm text-ink-dim',
                isBoxed && 'border border-gold-line bg-frame px-4 py-3 sm:px-5',
                className
            )}
        >
            <span
                aria-hidden
                className={classNames(
                    'grid h-8.5 w-8.5 flex-none place-items-center rounded-full border border-gold-line text-[0.95rem] shadow-[inset_0_0_0_3px_var(--color-panel),inset_0_0_0_4px_var(--color-gold-hair)]',
                    iconClassName
                )}
            >
                <FontAwesomeIcon icon={icon} />
            </span>
            <div className='min-w-0 wrap-anywhere'>
                {title && <p className='font-medium text-ink'>{title}</p>}
                {children}
            </div>
        </div>
    );
};

export default Notice;
