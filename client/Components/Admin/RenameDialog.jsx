import React, { useState } from 'react';
import { Button, toast } from '@heroui/react';

import Dialog from '../Site/Dialog';
import Field from '../Site/Field';
import PendingButton from '../Site/PendingButton';
import { useForceRenameMutation } from '../../redux/api';

const suggestName = () =>
    `player-${100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)}`;

const RenameDialog = ({ username, onClose, onRenamed }) => {
    const [newUsername, setNewUsername] = useState(suggestName);
    const [error, setError] = useState();
    const [forceRename, { isLoading }] = useForceRenameMutation();

    const rename = async () => {
        try {
            const result = await forceRename({
                username,
                newUsername: newUsername.trim()
            }).unwrap();
            toast.success(`${username} is now ${result.username}`);
            onRenamed?.(result.username);
            onClose();
        } catch (err) {
            setError(err?.data?.message || 'The user could not be renamed. Try again later.');
        }
    };

    return (
        <Dialog
            isOpen
            onOpenChange={(isOpen) => !isOpen && onClose()}
            title={`Rename ${username}`}
            size='sm'
            footer={
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={onClose}>
                        Cancel
                    </Button>
                    <PendingButton
                        variant='danger'
                        isDisabled={!newUsername.trim() || isLoading}
                        isPending={isLoading}
                        onPress={rename}
                    >
                        Rename
                    </PendingButton>
                </div>
            }
        >
            <div className='flex flex-col gap-3 pb-2'>
                <Field
                    label='New username'
                    value={newUsername}
                    onValueChange={(value) => {
                        setNewUsername(value);
                        setError(undefined);
                    }}
                    errorMessage={error}
                    maxLength={15}
                />
                <p className='text-sm text-ink-dim'>
                    They are signed out and any game they are in is closed. Their decks and records
                    stay with them, and players who blocked them still have them blocked.
                </p>
            </div>
        </Dialog>
    );
};

export default RenameDialog;
