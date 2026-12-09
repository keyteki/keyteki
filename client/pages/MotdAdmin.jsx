import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button, toast } from '@heroui/react';

import AdminPage from './AdminPage';
import Group from '../Components/Site/Group';
import Notice from '../Components/Site/Notice';
import RadioField from '../Components/Site/RadioField';
import PendingButton from '../Components/Site/PendingButton';
import { TextAreaField } from '../Components/Site/Field';
import { getMessageWithLinks } from '../util';
import { lobbySendMessage } from '../redux/socketActions';

const MotdAdmin = () => {
    const motdTypes = [
        { value: 'info', label: 'Info' },
        { value: 'success', label: 'Success' },
        { value: 'warning', label: 'Warning' },
        { value: 'error', label: 'Error' }
    ];

    const motd = useSelector((state) => state.lobby.motd);

    const [motdText, setMotdText] = useState(motd?.message);
    const [motdType, setMotdType] = useState(motd?.motdType ?? 'info');
    const [isSaving, setIsSaving] = useState(false);
    const [pendingPayload, setPendingPayload] = useState(null);

    const dispatch = useDispatch();

    useEffect(() => {
        if (!isSaving || !pendingPayload || !motd) {
            return;
        }

        if (
            motd.message === pendingPayload.message &&
            (motd.motdType ?? 'info') === pendingPayload.motdType
        ) {
            setIsSaving(false);
            setPendingPayload(null);
            toast.success('MOTD saved.');
        }
    }, [isSaving, motd, pendingPayload]);

    useEffect(() => {
        if (!isSaving) {
            return;
        }

        const timeoutId = setTimeout(() => {
            setIsSaving(false);
            setPendingPayload(null);
            toast.danger('Could not confirm MOTD save. Please try again.');
        }, 8000);

        return () => clearTimeout(timeoutId);
    }, [isSaving]);

    const liveText = motd?.message || '';
    const isChanged = (motdText || '') !== liveText || motdType !== (motd?.motdType ?? 'info');

    const publish = (message, type) => {
        const payload = { message, motdType: type };
        setMotdText(message);
        setIsSaving(true);
        setPendingPayload(payload);
        dispatch(lobbySendMessage('motd', payload));
    };

    return (
        <AdminPage
            section='motd'
            title='Message of the day'
            description='One line at the top of the lobby, shown to everyone as soon as you publish it.'
            footer={
                <div className='flex flex-wrap items-center gap-3'>
                    <span className={isChanged ? 'text-sm text-warning' : 'text-sm text-ink-faint'}>
                        {isChanged
                            ? 'Not published yet'
                            : liveText
                              ? 'This is the live message'
                              : 'No message is showing'}
                    </span>
                    <div className='ms-auto flex gap-2'>
                        <Button
                            variant='tertiary'
                            isDisabled={!liveText || isSaving}
                            onPress={() => publish('', motdType)}
                        >
                            Clear
                        </Button>
                        <PendingButton
                            variant='primary'
                            isDisabled={!isChanged || isSaving}
                            isPending={isSaving}
                            onPress={() => publish(motdText, motdType)}
                        >
                            Publish
                        </PendingButton>
                    </div>
                </div>
            }
        >
            <Group title='Message'>
                <div className='flex flex-col gap-4'>
                    <TextAreaField
                        aria-label='Message'
                        value={motdText || ''}
                        onValueChange={setMotdText}
                        minRows={3}
                        placeholder='Nothing shows while this is empty'
                    />
                    <RadioField
                        label='Type'
                        orientation='horizontal'
                        value={motdType}
                        onChange={setMotdType}
                        options={motdTypes}
                    />
                </div>
            </Group>
            <Group title='Preview' description='How it will look in the lobby.'>
                {motdText ? (
                    <Notice kind={motdType} isBoxed>
                        {getMessageWithLinks(motdText)}
                    </Notice>
                ) : (
                    <p className='text-sm text-ink-faint'>Nothing will show.</p>
                )}
            </Group>
        </AdminPage>
    );
};

MotdAdmin.displayName = 'MotdAdmin';

export default MotdAdmin;
