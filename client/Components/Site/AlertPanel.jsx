import React from 'react';
import Notice from './Notice';
import { getMessageWithLinks } from '../../util';

const kindOf = {
    danger: 'error',
    error: 'error',
    warning: 'warning',
    success: 'success'
};

const AlertPanel = ({ type = 'info', title, message, children, className }) => (
    <Notice kind={kindOf[type] || 'info'} title={title} isBoxed className={className}>
        {message && getMessageWithLinks(message)}
        {message && children ? ' ' : null}
        {children}
    </Notice>
);

AlertPanel.displayName = 'AlertPanel';

export default AlertPanel;
