import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import Dialog from '../Site/Dialog';
import Group from '../Site/Group';
import DeckList from '../Decks/DeckList.jsx';
import { Constants } from '../../constants.js';

const SelectDeckModal = ({
    deckFilter,
    onClose,
    onDeckSelected,
    expansions = Constants.Expansions
}) => {
    const standaloneDecks = useSelector((state) => state.cards.standaloneDecks);
    const { t } = useTranslation();

    return (
        <Dialog
            isOpen
            onOpenChange={(open) => !open && onClose()}
            title={t('Choose a deck')}
            size='lg'
            className='max-sm:px-0 sm:max-w-5xl'
            bodyClassName='flex flex-col gap-6 pb-6 max-sm:[&>*]:h-auto max-sm:[&>*]:shrink-0'
        >
            <DeckList
                deckFilter={deckFilter}
                hideActionButtons
                onDeckSelected={onDeckSelected}
                expansions={expansions}
            />
            {standaloneDecks?.length > 0 && (
                <Group title={t('Or choose a standalone deck')}>
                    <DeckList
                        standaloneDecks
                        deckFilter={deckFilter}
                        hideActionButtons
                        onDeckSelected={onDeckSelected}
                    />
                </Group>
            )}
        </Dialog>
    );
};

export default SelectDeckModal;
