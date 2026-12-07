import React, { forwardRef } from 'react';
import classNames from 'classnames';

const Frame = forwardRef(function Frame(
    { title, description, actions, footer, className, bodyClassName, children },
    ref
) {
    const hasHeader = title || description || actions;

    return (
        <section
            ref={ref}
            className={classNames(
                'frame relative flex flex-col bg-frame shadow-[0_18px_40px_var(--frame-shadow)]',
                className
            )}
        >
            {hasHeader && (
                <header className='flex flex-wrap items-start gap-x-6 gap-y-3 px-5.5 pt-7.5 sm:px-8'>
                    <div className='min-w-[min(100%,18rem)] flex-1'>
                        {title && (
                            <h2 className='text-balance font-display font-semibold text-2xl leading-[1.15] text-ink'>
                                {title}
                            </h2>
                        )}
                        {description && (
                            <p className='mt-1.5 max-w-prose text-sm text-ink-dim'>{description}</p>
                        )}
                    </div>
                    {actions && <div className='flex flex-wrap items-center gap-2'>{actions}</div>}
                </header>
            )}
            <div
                className={classNames(
                    'flex min-h-0 flex-1 flex-col px-5.5 pb-7.5 sm:px-8',
                    hasHeader ? 'pt-5.5' : 'pt-7.5',
                    bodyClassName ?? 'gap-7.5'
                )}
            >
                {children}
            </div>
            {footer && (
                <div className='sticky bottom-1.75 z-10 mx-2.5 border-t border-gold-line bg-panel px-3 pb-2.75 pt-3 sm:mx-3.5 sm:px-4.5 sm:pb-3.25 sm:pt-3.5'>
                    {footer}
                </div>
            )}
        </section>
    );
});

export default Frame;
