import React, { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import classNames from 'classnames';
import Gem from './Gem';

const SectionRail = ({ label, items, current }) => {
    const listRef = useRef();

    useLayoutEffect(() => {
        const list = listRef.current;
        const active = list?.querySelector('[aria-current="page"]');
        if (active && list.scrollWidth > list.clientWidth) {
            list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
        }
    }, [current]);

    return (
        <nav
            aria-label={label}
            ref={listRef}
            className='flex gap-1 overflow-x-auto border-b border-gold-line pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        >
            {items.map((item) => {
                const isCurrent = item.key === current;

                return (
                    <Link
                        key={item.key}
                        to={item.path}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={classNames(
                            'relative -mb-2 flex flex-none items-center px-5 pb-3.5 pt-2.5 font-display font-semibold text-base no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold motion-reduce:transition-none',
                            isCurrent
                                ? 'text-ink shadow-[inset_0_-2px_0_var(--color-gold)]'
                                : 'text-ink-dim hover:text-ink'
                        )}
                    >
                        {item.label}
                        {item.mark && (
                            <span
                                title={item.mark}
                                className='ml-2 h-1.5 w-1.5 flex-none rounded-full bg-warning'
                            />
                        )}
                        {isCurrent && (
                            <Gem size={14} className='absolute -bottom-1.75 left-1/2 -ml-1.75' />
                        )}
                    </Link>
                );
            })}
        </nav>
    );
};

export default SectionRail;
