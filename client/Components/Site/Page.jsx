import React, { forwardRef } from 'react';
import classNames from 'classnames';

const Page = forwardRef(function Page({ className, children, size = 'normal' }, ref) {
    return (
        <div
            ref={ref}
            className={classNames(
                'mx-auto flex w-full flex-col gap-6 px-2 py-4 sm:px-4 sm:py-6',
                {
                    'max-w-110': size === 'narrow',
                    'max-w-235': size === 'normal'
                },
                className
            )}
        >
            {children}
        </div>
    );
});

export default Page;
