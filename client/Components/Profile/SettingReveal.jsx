import React from 'react';
import classNames from 'classnames';

const SettingReveal = ({ show, children }) => (
    <div
        inert={!show}
        className={classNames(
            'grid transition-[grid-template-rows,opacity] duration-250 ease-in-out motion-reduce:transition-none',
            show ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        )}
    >
        <div className='-m-1 min-h-0 overflow-hidden p-1'>{children}</div>
    </div>
);

export default SettingReveal;
