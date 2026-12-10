import React from 'react';
import classNames from 'classnames';

const SettingRow = ({ label, hint, control, className }) => (
    <div
        className={classNames(
            'flex items-center justify-between gap-5 border-t border-gold-hair px-0.5 py-3 last:border-b',
            className
        )}
    >
        <span className='flex min-w-0 flex-col'>
            <span className='text-base text-ink'>{label}</span>
            {hint && <span className='text-sm text-ink-faint'>{hint}</span>}
        </span>
        <span className='shrink-0'>{control}</span>
    </div>
);

export default SettingRow;
