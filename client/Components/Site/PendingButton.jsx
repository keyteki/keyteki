import React from 'react';
import { Button, Spinner } from '@heroui/react';

const PendingButton = ({ isPending = false, children, ...props }) => (
    <Button {...props} isPending={isPending}>
        {isPending && <Spinner color='current' size='sm' />}
        {children}
    </Button>
);

export default PendingButton;
