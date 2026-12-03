import React from 'react';
import { Button } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import Dialog from './Dialog';

const ConfirmDialog = ({
    isOpen,
    onOpenChange,
    title,
    message,
    onOk,
    onCancel,
    okLabel,
    cancelLabel,
    placement = 'center',
    isDestructive = false
}) => {
    const { t } = useTranslation();

    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            title={title ?? t('Are you sure?')}
            placement={placement}
            size='sm'
            footer={({ close }) => (
                <div className='flex justify-end gap-2'>
                    <Button
                        variant='tertiary'
                        onPress={() => {
                            close();
                            onCancel?.();
                        }}
                    >
                        {cancelLabel ?? t('No')}
                    </Button>
                    <Button
                        variant={isDestructive ? 'danger' : 'primary'}
                        onPress={() => {
                            close();
                            onOk?.();
                        }}
                    >
                        {okLabel ?? t('Yes')}
                    </Button>
                </div>
            )}
        >
            <p className='text-ink-dim'>{message}</p>
        </Dialog>
    );
};

export default ConfirmDialog;
