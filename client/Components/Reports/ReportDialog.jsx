import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Button, Checkbox, toast } from '@heroui/react';

import Dialog from '../Site/Dialog';
import RadioField from '../Site/RadioField';
import PendingButton from '../Site/PendingButton';
import { TextAreaField } from '../Site/Field';
import { sendReport } from '../../redux/middleware/socket-middleware';
import { useAddBlockListEntryMutation } from '../../redux/api';
import { useBlockedNames } from './useBlockedNames';

// Must stay in step with ReportReasons in server/reports.js
export const ReportReasons = [
    { value: 'harassment', label: 'Harassment or bullying' },
    { value: 'hate', label: 'Hate speech' },
    { value: 'sexual', label: 'Sexual content' },
    { value: 'threats', label: 'Threats or violence' },
    { value: 'self-harm', label: 'Suicide or self-harm' },
    { value: 'spam', label: 'Spam or scams' },
    { value: 'username', label: 'Offensive username' },
    { value: 'other', label: 'Something else' }
];

const MaxDetailsLength = 1000;

const ReportDialog = ({ target, onClose }) => {
    const { t } = useTranslation();
    const user = useSelector((state) => state.account.user);
    const [addBlockListEntry] = useAddBlockListEntryMutation();
    const [reason, setReason] = useState(target.source === 'user' ? 'username' : undefined);
    const [details, setDetails] = useState('');
    const alreadyBlocked = useBlockedNames().has(target.username.toLowerCase());
    const [block, setBlock] = useState(!alreadyBlocked);
    const [isSending, setIsSending] = useState(false);
    const needsDetails = target.source === 'user' && !!reason && reason !== 'username';

    const send = async () => {
        setIsSending(true);
        const { source, messageId, username } = target;
        const response = await sendReport(
            { source, messageId, username, reason, details },
            { inGame: target.inGame }
        );
        setIsSending(false);

        if (!response.success) {
            toast.danger(t(response.message || "The report couldn't be sent, try again later"));
            return;
        }

        if (block && !alreadyBlocked) {
            addBlockListEntry({ username: user.username, blockee: target.username });
        }

        toast.success(t('Thanks, a moderator will look at your report'));
        onClose();
    };

    return (
        <Dialog
            isOpen
            onOpenChange={(isOpen) => !isOpen && onClose()}
            title={t('Report {{name}}', { name: target.username })}
            footer={
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={onClose}>
                        {t('Cancel')}
                    </Button>
                    <PendingButton
                        variant='danger'
                        isDisabled={!reason || (needsDetails && !details.trim()) || isSending}
                        isPending={isSending}
                        onPress={send}
                    >
                        {t('Send report')}
                    </PendingButton>
                </div>
            }
        >
            <div className='flex flex-col gap-4 pb-2'>
                {target.text && (
                    <blockquote className='border-l-2 border-gold-hair bg-well px-3 py-2 text-sm text-ink wrap-anywhere'>
                        {target.text}
                    </blockquote>
                )}
                <RadioField
                    label={t('What is wrong with it?')}
                    value={reason}
                    onChange={setReason}
                    options={ReportReasons.map((option) => ({
                        value: option.value,
                        label: t(option.label)
                    }))}
                />
                <TextAreaField
                    label={t('Anything else a moderator should know')}
                    description={
                        needsDetails
                            ? t('Say what the player did, so a moderator can look into it')
                            : undefined
                    }
                    value={details}
                    onValueChange={setDetails}
                    minRows={3}
                    maxLength={MaxDetailsLength}
                />
                {!alreadyBlocked && (
                    <Checkbox isSelected={block} onChange={setBlock}>
                        <Checkbox.Content className='flex items-center gap-2'>
                            <Checkbox.Control>
                                <Checkbox.Indicator />
                            </Checkbox.Control>
                            <span className='text-sm text-ink'>
                                {t('Also block {{name}}', { name: target.username })}
                            </span>
                        </Checkbox.Content>
                    </Checkbox>
                )}
                <p className='text-xs text-ink-faint'>
                    {t(
                        'Moderators see what you report, the chat before it and who sent the report. They will not tell the player who reported them.'
                    )}
                </p>
            </div>
        </Dialog>
    );
};

export default ReportDialog;
