import React, { useState } from 'react';
import { Button, toast } from '@heroui/react';

import Dialog from '../Site/Dialog';
import SelectField from '../Site/SelectField';
import Notice from '../Site/Notice';
import PendingButton from '../Site/PendingButton';
import { TextAreaField } from '../Site/Field';
import { useWarnFromReportMutation } from '../../redux/api';

export const WarningTerms = [
    { id: 'harassment', label: 'Harassment, bullying or threats' },
    { id: 'hate', label: 'Hate speech, or abuse of anyone for who they are' },
    { id: 'sexual', label: 'Sexual content' },
    { id: 'selfharm', label: 'Encouraging suicide, self-harm or eating disorders' },
    { id: 'spam', label: 'Spam, scams or links to harmful sites' },
    { id: 'illegal', label: 'Anything else that is illegal' },
    { id: 'accounts', label: 'Pretending to be someone else, or getting around a ban' }
];

const TermForReason = {
    harassment: 'harassment',
    threats: 'harassment',
    hate: 'hate',
    sexual: 'sexual',
    'self-harm': 'selfharm',
    spam: 'spam'
};

const MaxMessageLength = 500;

export const MessageNotRemoved =
    "The message couldn't be removed. Remove it from the lobby chat instead.";

const WarnDialog = ({ report, note, deleteMessage, onClose }) => {
    const [term, setTerm] = useState(TermForReason[report.reason] ?? null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState();
    const [warnFromReport, { isLoading }] = useWarnFromReportMutation();

    const warn = async () => {
        try {
            const result = await warnFromReport({
                id: report.id,
                term,
                message,
                note,
                deleteMessage
            }).unwrap();
            toast.success(`${report.reportedUser} has been warned`);
            if (result.messageNotRemoved) {
                toast.warning(MessageNotRemoved);
            }
            onClose();
        } catch (err) {
            setError(err?.data?.message || 'The warning could not be saved. Try again later.');
        }
    };

    return (
        <Dialog
            isOpen
            onOpenChange={(isOpen) => !isOpen && onClose()}
            title={`Warn ${report.reportedUser}`}
            footer={
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={onClose}>
                        Cancel
                    </Button>
                    <PendingButton
                        isDisabled={!term || isLoading}
                        isPending={isLoading}
                        onPress={warn}
                    >
                        Warn
                    </PendingButton>
                </div>
            }
        >
            <div className='flex flex-col gap-3 pb-2'>
                <SelectField
                    label='Term broken'
                    placeholder='Choose a term'
                    items={WarningTerms}
                    value={term}
                    onChange={(value) => {
                        setTerm(value);
                        setError(undefined);
                    }}
                />
                <TextAreaField
                    label='Message to the player'
                    description="Optional. Don't say who reported them, or quote what they said."
                    value={message}
                    onValueChange={(value) => {
                        setMessage(value);
                        setError(undefined);
                    }}
                    minRows={2}
                    maxLength={MaxMessageLength}
                />
                <p className='text-sm text-ink-dim'>
                    They see the warning the next time they use the site, and must acknowledge it
                    before carrying on. The report is closed as actioned, with your note.
                </p>
                {error && <Notice kind='error'>{error}</Notice>}
            </div>
        </Dialog>
    );
};

export default WarnDialog;
