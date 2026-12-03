import React, { useMemo, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, toast } from '@heroui/react';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Dialog from '../Components/Site/Dialog';
import Notice from '../Components/Site/Notice';
import PendingButton from '../Components/Site/PendingButton';
import useMediaQuery from '../Components/Site/useMediaQuery';
import DeckList from '../Components/Decks/DeckList';
import ViewDeck, { ViewDeckActions } from '../Components/Decks/ViewDeck';
import ImportDeck from '../Components/Decks/ImportDeck';
import ApiStatus from '../Components/Site/ApiStatus';
import { useDeleteDecksMutation } from '../redux/api';
import { cardsActions } from '../redux/slices/cardsSlice';

const DecksComponent = () => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [showImportModal, setShowImportModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [selectedDecks, setSelectedDecks] = useState([]);
    const [deleteError, setDeleteError] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isViewOpen, setIsViewOpen] = useState(false);
    const isWide = useMediaQuery('(min-width: 1024px)');
    const [deleteDecks] = useDeleteDecksMutation();
    const isDeckDeleted = useSelector((state) => state.cards.deckDeleted);
    const apiState = useMemo(
        () => (isDeckDeleted ? { success: true, message: t('Deck deleted successfully') } : null),
        [isDeckDeleted, t]
    );
    const selectedDeck = useSelector((state) => state.cards.selectedDeck);
    const selectedDeckCount = selectedDecks.length;
    const selectedRowIds = useMemo(
        () => selectedDecks.map((deck) => String(deck.id)),
        [selectedDecks]
    );

    const deleteSelectedDecks = async () => {
        const ids = [...new Set(selectedDecks.map((deck) => deck.id))];
        if (ids.length === 0) {
            return;
        }

        setIsDeleting(true);
        setDeleteError(null);

        try {
            await deleteDecks(ids).unwrap();
            toast.success(
                ids.length === 1
                    ? t('Deck deleted successfully')
                    : t('{{count}} decks deleted successfully', { count: ids.length })
            );
            setShowDeleteModal(false);
            setSelectedDecks([]);
        } catch (error) {
            const message = error?.data?.message || t('Failed to delete selected deck(s).');
            setDeleteError(message);
            toast.danger(message);
        } finally {
            setIsDeleting(false);
        }
    };

    React.useEffect(() => {
        if (!isDeckDeleted) {
            return;
        }

        setSelectedDecks([]);
    }, [isDeckDeleted]);

    const deckList = (
        <DeckList
            onDeleteDecks={() => setShowDeleteModal(true)}
            onImportDeck={() => setShowImportModal(true)}
            onNavigateAllianceDeck={() => navigate('/decks/alliance')}
            onDeckSelected={() => setIsViewOpen(true)}
            onSelectionChange={(nextDecks) => {
                setSelectedDecks((currentDecks) => {
                    const currentIds = currentDecks.map((deck) => String(deck.id)).sort();
                    const nextIds = nextDecks.map((deck) => String(deck.id)).sort();

                    if (
                        currentIds.length === nextIds.length &&
                        currentIds.every((id, index) => id === nextIds[index])
                    ) {
                        return currentDecks;
                    }

                    return nextDecks;
                });
            }}
            selectedDeckCount={selectedDeckCount}
            selectedRows={selectedRowIds}
        />
    );

    return (
        <Page size='wide' className='lg:h-full lg:min-h-0'>
            <ApiStatus state={apiState} onClose={() => dispatch(cardsActions.clearDeckStatus())} />
            <div className='grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-2'>
                <Frame title={t('Your decks')} className='min-h-0' bodyClassName='min-h-0 gap-5'>
                    {deckList}
                </Frame>
                {isWide && (
                    <Frame
                        title={selectedDeck?.name}
                        actions={selectedDeck && <ViewDeckActions deck={selectedDeck} />}
                        className='min-h-0'
                        bodyClassName='min-h-0 overflow-y-auto gap-5'
                    >
                        {selectedDeck ? (
                            <ViewDeck deck={selectedDeck} />
                        ) : (
                            <p className='py-8 text-center text-sm text-ink-dim'>
                                {t('Choose a deck to see its cards.')}
                            </p>
                        )}
                    </Frame>
                )}
            </div>

            {!isWide && selectedDeck && (
                <Dialog
                    isOpen={isViewOpen}
                    onOpenChange={setIsViewOpen}
                    title={selectedDeck.name}
                    size='lg'
                    bodyClassName='flex flex-col gap-4 pb-6'
                >
                    <div className='flex flex-wrap gap-2'>
                        <ViewDeckActions deck={selectedDeck} />
                    </div>
                    <ViewDeck deck={selectedDeck} />
                </Dialog>
            )}

            <Dialog
                isOpen={showImportModal}
                onOpenChange={setShowImportModal}
                title={t('Import Deck')}
                size='lg'
                bodyClassName='pb-6'
            >
                <ImportDeck onClose={() => setShowImportModal(false)} />
            </Dialog>

            <Dialog
                isOpen={showDeleteModal}
                onOpenChange={(open) => {
                    setShowDeleteModal(open);
                    if (!open) {
                        setDeleteError(null);
                    }
                }}
                title={t('Delete Decks')}
                size='sm'
                bodyClassName='flex flex-col gap-3'
                footer={
                    <div className='flex justify-end gap-2'>
                        <Button
                            variant='tertiary'
                            isDisabled={isDeleting}
                            onPress={() => setShowDeleteModal(false)}
                        >
                            {t('Cancel')}
                        </Button>
                        <PendingButton
                            variant='danger'
                            isDisabled={selectedDeckCount === 0 || isDeleting}
                            isPending={isDeleting}
                            onPress={deleteSelectedDecks}
                        >
                            {t('Delete')}
                        </PendingButton>
                    </div>
                }
            >
                <p className='text-sm text-ink-dim'>
                    {selectedDeckCount === 1
                        ? t('Are you sure you want to delete this deck?')
                        : t('Are you sure you want to delete {{count}} decks?', {
                              count: selectedDeckCount
                          })}
                </p>
                {deleteError && <Notice kind='error'>{deleteError}</Notice>}
            </Dialog>
        </Page>
    );
};

DecksComponent.displayName = 'Decks';

export default DecksComponent;
