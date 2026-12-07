import React, { useMemo, useState } from 'react';
import { Button } from '@heroui/react';
import { useTranslation } from 'react-i18next';

import Dialog from '../Site/Dialog';
import GameConfiguration from './GameConfiguration';

const settingNames = ['orderForcedAbilities', 'confirmOneClick', 'useHalfSizedCards'];

const GameConfigurationModal = ({ optionSettings, onClose, onOptionSettingToggle }) => {
    const { t } = useTranslation();
    const saved = useMemo(
        () => Object.fromEntries(settingNames.map((name) => [name, !!optionSettings?.[name]])),
        [optionSettings]
    );
    // Taken once on opening, so the saved settings changing while it is open don't undo what is being changed
    const [draft, setDraft] = useState(saved);
    const changed = settingNames.filter((name) => draft[name] !== saved[name]);
    const dirty = changed.length > 0;

    const save = () => {
        for (const name of changed) {
            onOptionSettingToggle(name, draft[name]);
        }
        onClose();
    };

    return (
        <Dialog
            isOpen
            onOpenChange={(open) => !open && onClose()}
            title={t('Game settings')}
            size='lg'
            className='sm:max-w-[40rem]'
            footer={
                <div className='flex w-full items-center justify-end gap-3'>
                    <span
                        aria-live='polite'
                        className='mr-auto text-sm text-warning max-sm:sr-only'
                    >
                        {dirty ? t('You have unsaved changes') : ''}
                    </span>
                    <Button variant='tertiary' onPress={dirty ? () => setDraft(saved) : onClose}>
                        {dirty ? t('Discard') : t('Close')}
                    </Button>
                    <Button variant='primary' isDisabled={!dirty} onPress={save}>
                        {t('Save changes')}
                    </Button>
                </div>
            }
        >
            <GameConfiguration
                values={draft}
                onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
            />
        </Dialog>
    );
};

GameConfigurationModal.displayName = 'GameConfigurationModal';

export default GameConfigurationModal;
