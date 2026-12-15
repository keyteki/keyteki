import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@heroui/react';
import { useSelector } from 'react-redux';
import { faSync, faTrash } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import DeckSummary from './DeckSummary';
import DeckTagEditor from './DeckTagEditor';
import ConfirmDialog from '../Site/ConfirmDialog';
import { useDeleteDeckMutation, useRefreshAccoladesMutation } from '../../redux/api';

export const ViewDeckActions = ({ deck, onDeleted }) => {
    const [deleteDeck] = useDeleteDeckMutation();
    const [refreshAccolades] = useRefreshAccoladesMutation();
    const { t } = useTranslation();
    const user = useSelector((state) => state.account.user);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const showAccolades = user?.settings?.optionSettings?.showAccolades ?? true;

    const handleRefreshAccolades = async () => {
        setIsRefreshing(true);
        try {
            await refreshAccolades(deck.id);
        } finally {
            setIsRefreshing(false);
        }
    };

    return (
        <>
            {showAccolades && (
                <Button
                    size='sm'
                    variant='tertiary'
                    onPress={handleRefreshAccolades}
                    isDisabled={isRefreshing}
                >
                    <Icon icon={faSync} spin={isRefreshing} />
                    {t('Refresh Accolades')}
                </Button>
            )}
            <Button
                size='sm'
                variant='ghost'
                className='text-danger'
                onPress={() => setIsDeleteOpen(true)}
            >
                <Icon icon={faTrash} />
                {t('Delete')}
            </Button>
            <ConfirmDialog
                isOpen={isDeleteOpen}
                onOpenChange={setIsDeleteOpen}
                title={t('Delete Deck')}
                message={t('Are you sure you want to delete this deck?')}
                okLabel={t('Delete')}
                cancelLabel={t('Cancel')}
                isDestructive
                onOk={async () => {
                    const result = await deleteDeck(deck.id);
                    if (!result.error) {
                        onDeleted?.();
                    }
                }}
            />
        </>
    );
};

const ViewDeck = ({ deck }) => {
    const username = useSelector((state) => state.account.user?.username);

    return (
        <>
            {deck.username && deck.username === username && (
                <DeckTagEditor key={deck.id} deck={deck} />
            )}
            <DeckSummary deck={deck} />
        </>
    );
};

export default ViewDeck;
