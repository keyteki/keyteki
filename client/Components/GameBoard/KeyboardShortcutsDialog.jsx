import { Kbd } from '@heroui/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

import Dialog from '../Site/Dialog';
import { shortcutList } from './keyboardShortcuts';

const namedKeys = ['Space', 'Enter', 'Esc'];

const Key = ({ children }) => (
    <Kbd>
        <Kbd.Content>{children}</Kbd.Content>
    </Kbd>
);

const KeyRange = ({ from, to }) => {
    const { t } = useTranslation();
    const [before, between, after] = t('{{from}} to {{to}}', { from: '|', to: '|' }).split('|');
    return (
        <>
            {before}
            <Key>{from}</Key>
            {between}
            <Key>{to}</Key>
            {after}
        </>
    );
};

const KeyboardShortcutsDialog = ({ isOpen, onClose }) => {
    const { t } = useTranslation();
    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={t('Keyboard shortcuts')}
            bodyClassName='pb-6'
        >
            <table className='w-full text-sm'>
                <tbody>
                    {shortcutList.map(({ keys, description }) => (
                        <tr key={keys.join('-')} className='border-b border-gold-hair'>
                            <td className='whitespace-nowrap py-2 pr-4'>
                                {keys.length > 1 ? (
                                    <KeyRange from={keys[0]} to={keys[1]} />
                                ) : (
                                    <Key>{namedKeys.includes(keys[0]) ? t(keys[0]) : keys[0]}</Key>
                                )}
                            </td>
                            <td className='py-2 text-ink-dim'>{t(description)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className='mt-3 text-xs text-ink-faint'>
                {t(
                    'Shortcuts are ignored while you are typing. They can be turned off in your profile.'
                )}
            </p>
        </Dialog>
    );
};

export default KeyboardShortcutsDialog;
