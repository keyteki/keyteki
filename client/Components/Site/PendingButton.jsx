import React from 'react';
import { Button, Spinner } from '@heroui/react';

const PendingButton = ({ isPending = false, children, ...props }) => (
    <Button {...props} isPending={isPending}>
        {isPending && <Spinner color='current' size='sm' />}
        {/* Browser translation moves bare text, and inserting the spinner before it then throws */}
        <span className='contents'>{children}</span>
    </Button>
);

export default PendingButton;
