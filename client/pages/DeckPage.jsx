import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Icon from '../Components/Icon';
import Notice from '../Components/Site/Notice';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import ViewDeck, { ViewDeckActions } from '../Components/Decks/ViewDeck';
import { useGetDeckQuery } from '../redux/api';

const DeckPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { deckId } = useParams();
    const selectedDeck = useSelector((state) => state.cards.selectedDeck);
    const deck = String(selectedDeck?.id) === deckId ? selectedDeck : null;
    const { isError } = useGetDeckQuery(deckId, { skip: !!deck });

    return (
        <Page size='normal'>
            <Link
                to='/decks'
                className='flex w-fit items-center gap-2 text-sm text-gold hover:text-ink'
            >
                <Icon icon={faChevronLeft} />
                {t('Your decks')}
            </Link>
            <Frame
                title={deck?.name}
                actions={
                    deck && <ViewDeckActions deck={deck} onDeleted={() => navigate('/decks')} />
                }
                bodyClassName='gap-5'
            >
                {deck ? (
                    <ViewDeck deck={deck} />
                ) : isError ? (
                    <Notice kind='error'>{t('This deck could not be loaded.')}</Notice>
                ) : (
                    <LoadingSpinner />
                )}
            </Frame>
        </Page>
    );
};

DeckPage.displayName = 'DeckPage';

export default DeckPage;
