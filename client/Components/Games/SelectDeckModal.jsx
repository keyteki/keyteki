import React, { useState } from 'react';
import { Tabs } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import Dialog from '../Site/Dialog';
import DeckList from '../Decks/DeckList.jsx';
import { Constants } from '../../constants.js';

const SelectDeckModal = ({
    deckFilter,
    onClose,
    onDeckSelected,
    expansions = Constants.Expansions
}) => {
    const hasStandaloneDecks = useSelector((state) => state.cards.standaloneDecks?.length > 0);
    const [source, setSource] = useState('mine');
    const { t } = useTranslation();

    return (
        <Dialog
            isOpen
            onOpenChange={(open) => !open && onClose()}
            title={t('Choose a deck')}
            size='lg'
            className='max-sm:px-0 sm:h-full sm:max-w-5xl'
            bodyClassName='flex flex-col gap-4 pb-6 max-sm:[&>*]:h-auto max-sm:[&>*]:shrink-0'
        >
            {hasStandaloneDecks && (
                <Tabs
                    className='shrink-0'
                    selectedKey={source}
                    onSelectionChange={(key) => setSource(String(key))}
                >
                    <Tabs.ListContainer>
                        <Tabs.List aria-label={t('Deck source')}>
                            <Tabs.Tab id='mine' className='whitespace-nowrap px-3 text-sm'>
                                {t('My decks')}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id='standalone' className='whitespace-nowrap px-3 text-sm'>
                                {t('Standalone decks')}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                        </Tabs.List>
                    </Tabs.ListContainer>
                </Tabs>
            )}
            <DeckList
                key={source}
                standaloneDecks={source === 'standalone'}
                deckFilter={deckFilter}
                hideActionButtons
                onDeckSelected={onDeckSelected}
                expansions={expansions}
            />
        </Dialog>
    );
};

export default SelectDeckModal;
