import React, { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { sortBy } from 'underscore';

import { Constants } from '../../constants';
import { useUpdateAccoladeShownMutation } from '../../redux/api';
import Notice from '../Site/Notice';
import CardHoverPreview from '../Site/CardHoverPreview';
import CardBack from './CardBack';
import DeckRecord from './DeckRecord';

import AmberImage from '../../assets/img/enhancements/amberui.png';
import CaptureImage from '../../assets/img/enhancements/captureui.png';
import DamageImage from '../../assets/img/enhancements/damageui.png';
import DiscardImage from '../../assets/img/enhancements/discardui.png';
import DrawImage from '../../assets/img/enhancements/drawui.png';
import PowerImage from '../../assets/img/enhancements/powerui.png';

const DeckSummary = ({ deck }) => {
    const { t, i18n } = useTranslation();
    const [triggerUpdateAccoladeShown] = useUpdateAccoladeShownMutation();
    const user = useSelector((state) => state.account.user);
    const showAccolades = user?.settings?.optionSettings?.showAccolades ?? true;
    const getHouseLabel = (house) => {
        const translated = t(house) || '';
        return translated ? translated[0].toUpperCase() + translated.slice(1) : translated;
    };
    const [hoveredCard, setHoveredCard] = useState(null);
    const [hoverPosition, setHoverPosition] = useState({ x: 0, y: 0 });
    const cardsByHouse = {};
    const enhancements = {};
    const orderedHouses = Constants.Houses.filter((house) => deck.houses.includes(house));

    const handleAccoladeClick = (accolade) => {
        if (!accolade.shown) {
            const shownCount = deck.accolades.filter((a) => a.shown).length;
            if (shownCount >= 3) {
                return;
            }
        }
        triggerUpdateAccoladeShown({
            deckId: deck.id,
            accoladeId: accolade.id,
            shown: !accolade.shown
        });
    };

    const updateHoverPosition = (event) => {
        let y = event.clientY;
        const yPlusHeight = y + 420;

        if (yPlusHeight >= window.innerHeight) {
            y -= yPlusHeight - window.innerHeight;
        }

        setHoverPosition({ x: event.clientX + 5, y });
    };

    for (const house of orderedHouses) {
        cardsByHouse[house] = [];
        const filteredCards = sortBy(
            deck.cards.filter((c) => c.card?.house === house && c.card?.name && !c.isNonDeck),
            (c) => c.card.name
        );

        for (const card of filteredCards) {
            for (let i = 0; i < card.count; i++) {
                let cardClass = 'deck-card-link';

                if (card.card.enhancements) {
                    cardClass += ' enhanced-card';
                    for (const e of card.card.enhancements) {
                        enhancements[e] = 1 + (enhancements[e] || 0);
                    }
                }

                cardsByHouse[house].push(
                    <div
                        key={`${card.dbId}${i}`}
                        className={cardClass}
                        onMouseEnter={(event) => {
                            setHoveredCard(card.card);
                            updateHoverPosition(event);
                        }}
                        onMouseMove={updateHoverPosition}
                        onMouseLeave={() => setHoveredCard(null)}
                    >
                        {card.card.locale && card.card.locale[i18n.language]
                            ? card.card.locale[i18n.language].name
                            : card.card.name}
                        {card.card.maverick && (
                            <img className='h-4 w-4' src={Constants.MaverickIcon} />
                        )}
                        {card.card.anomaly && (
                            <img className='h-4 w-4' src={Constants.AnomalyIcon} />
                        )}
                    </div>
                );
            }
        }
    }

    let nonDeckCards = deck.cards
        .filter((c) => c.isNonDeck)
        // Filter out archon power cards
        .filter((c) => !c.card || c.card.type !== 'archon power')
        // Deduplicate token creatures (not prophecy cards)
        .filter((card, idx, arr) => {
            if (card.card && card.card.type === 'token creature') {
                // Only keep the first occurrence of each token card id (and prophecyId if present)
                return (
                    arr.findIndex(
                        (c) =>
                            c.card &&
                            c.card.type === 'token creature' &&
                            c.id === card.id &&
                            (c.prophecyId || null) === (card.prophecyId || null)
                    ) === idx
                );
            }
            return true;
        })
        .sort((a, b) => {
            // Sort prophecy cards by ProphecyId first, then by dbId
            if (a.card.type === 'prophecy' && b.card.type === 'prophecy') {
                // Both are prophecies - sort by ProphecyId first, then by dbId
                const aId = a.prophecyId || 999;
                const bId = b.prophecyId || 999;
                if (aId !== bId) {
                    return aId - bId;
                }
                return a.dbId - b.dbId;
            }
            // If only one is a prophecy or neither is a prophecy, maintain original order
            return a.dbId - b.dbId;
        })
        .map((card, i) => {
            return (
                <div
                    key={`${card.dbId}${i}`}
                    className='deck-card-link'
                    onMouseEnter={(event) => {
                        setHoveredCard(card.card);
                        updateHoverPosition(event);
                    }}
                    onMouseMove={updateHoverPosition}
                    onMouseLeave={() => setHoveredCard(null)}
                >
                    {card.card.locale && card.card.locale[i18n.language]
                        ? card.card.locale[i18n.language].name
                        : card.card.name}
                    {card.card.maverick && <img className='h-4 w-4' src={Constants.MaverickIcon} />}
                    {card.card.anomaly && <img className='h-4 w-4' src={Constants.AnomalyIcon} />}
                </div>
            );
        });

    const totalGames = parseInt(deck.wins || 0) + parseInt(deck.losses || 0);

    const hasMissingCards = deck.cards.some(
        (c) => !c.isNonDeck && (!c.card?.name || !c.card?.house)
    );

    return (
        <div className='deck-summary w-full'>
            <div className='flex flex-wrap items-start gap-4'>
                <div className='w-full max-w-52 shrink-0 aspect-[5/7] sm:w-[32%]'>
                    <CardBack
                        className='block h-full w-full overflow-hidden'
                        imageClassName='!h-full !w-full !max-h-full !max-w-full'
                        deck={deck}
                    />
                </div>
                <div className='min-w-56 flex-1'>
                    <dl className='grid max-w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1'>
                        {[
                            [t('Wins'), deck.wins],
                            [t('Losses'), deck.losses],
                            [t('Total'), totalGames],
                            [t('Win Rate'), `${deck.winRate?.toFixed(2) ?? 0}%`]
                        ].map(([term, value]) => (
                            <React.Fragment key={term}>
                                <dt className='text-sm text-ink-faint'>{term}</dt>
                                <dd className='text-right font-display font-semibold tabular-nums text-ink'>
                                    {value}
                                </dd>
                            </React.Fragment>
                        ))}
                    </dl>
                    {deck.record && (
                        <div className='mt-3 max-w-72'>
                            <div className='mb-1 text-xs text-ink-faint'>
                                {t('All players · last 12 months')}
                            </div>
                            <DeckRecord record={deck.record} size='full' />
                        </div>
                    )}
                    {Object.keys(enhancements).length > 0 ? (
                        <div className='deck-enhancements flex flex-wrap items-center gap-3 ps-0 pt-3'>
                            <div className='deck-enhancement inline-flex items-center'>
                                <img src={AmberImage} className='deck-img-enhancement' />
                                <span className='pl-1'>{enhancements.amber || 0}</span>
                            </div>
                            <div className='deck-enhancement inline-flex items-center'>
                                <img src={CaptureImage} className='deck-img-enhancement' />
                                <span className='pl-1'>{enhancements.capture || 0}</span>
                            </div>
                            <div className='deck-enhancement inline-flex items-center'>
                                <img src={DrawImage} className='deck-img-enhancement' />
                                <span className='pl-1'>{enhancements.draw || 0}</span>
                            </div>
                            <div className='deck-enhancement inline-flex items-center'>
                                <img src={DamageImage} className='deck-img-enhancement' />
                                <span className='pl-1'>{enhancements.damage || 0}</span>
                            </div>
                            <div className='deck-enhancement inline-flex items-center'>
                                <img src={DiscardImage} className='deck-img-enhancement' />
                                <span className='pl-1'>{enhancements.discard || 0}</span>
                            </div>
                            <div className='deck-enhancement inline-flex items-center'>
                                <img src={PowerImage} className='deck-img-enhancement' />
                                <span className='pl-1'>{enhancements.power || 0}</span>
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
            {showAccolades && deck.accolades && deck.accolades.length > 0 && (
                <div className='mt-2.5 mb-2 flex flex-wrap justify-start'>
                    {deck.accolades.map((accolade, index) => {
                        const shownCount = deck.accolades.filter((a) => a.shown).length;
                        const canSelect = accolade.shown || shownCount < 3;
                        const className = [
                            'mx-1 w-10 h-auto',
                            canSelect
                                ? 'cursor-pointer hover:opacity-80'
                                : 'cursor-not-allowed opacity-30',
                            accolade.shown ? 'rounded-sm ring-2 ring-gold' : ''
                        ]
                            .filter(Boolean)
                            .join(' ');
                        return (
                            <img
                                key={index}
                                src={accolade.image}
                                alt={accolade.name}
                                title={accolade.name}
                                className={className}
                                onClick={() => canSelect && handleAccoladeClick(accolade)}
                            />
                        );
                    })}
                </div>
            )}
            {hasMissingCards && (
                <Notice kind='warning' className='mt-3'>
                    <Trans i18nKey='decksummary.cardsMissing'>
                        Some cards in this deck could not be loaded. Please refresh the page. If the
                        issue persists, report it as a bug.
                    </Trans>
                </Notice>
            )}
            <div className='relative mt-5 grid grid-cols-1 gap-5 sm:justify-start sm:gap-x-8 sm:[grid-template-columns:repeat(3,max-content)]'>
                <CardHoverPreview card={hoveredCard} position={hoverPosition} />
                {orderedHouses.map((house) => {
                    return (
                        <div key={house} className='w-fit text-left'>
                            <h3 className='flex items-center gap-2 border-b border-gold-hair pb-1.5 font-display font-semibold text-gold'>
                                <img className='w-7' alt='' src={Constants.HouseIconPaths[house]} />
                                {getHouseLabel(house)}
                            </h3>
                            <div className='pt-2'>{cardsByHouse[house]}</div>
                        </div>
                    );
                })}
            </div>

            {deck.cards.some((c) => c.isNonDeck && (!c.card || c.card.type !== 'archon power')) && (
                <div className='mt-6 w-fit'>
                    <h3 className='border-b border-gold-hair pb-1.5 font-display font-semibold text-gold'>
                        {t('Non-Deck Cards')}
                    </h3>
                    <div className='pt-2'>{nonDeckCards}</div>
                </div>
            )}
        </div>
    );
};

DeckSummary.displayName = 'DeckSummary';

export default DeckSummary;
