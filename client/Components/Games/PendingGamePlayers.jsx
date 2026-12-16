import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@heroui/react';
import { faFlag } from '@fortawesome/free-regular-svg-icons';

import UserAvatar from '../Site/UserAvatar';
import DeckStatus from '../Decks/DeckStatus';
import DeckRecord from '../Decks/DeckRecord';
import { getRoleClass } from '../../util';
import BotTag from '../Site/BotTag';
import Icon from '../Icon';

const PendingGamePlayers = ({ currentGame, user, onSelectDeck, onReportPlayer }) => {
    const { t } = useTranslation();
    const players = Object.values(currentGame.players || {}).sort((left, right) => {
        if (left.name === currentGame.owner) {
            return -1;
        }
        if (right.name === currentGame.owner) {
            return 1;
        }

        return left.name.localeCompare(right.name);
    });
    const openSeats = Math.max(0, 2 - players.length);
    const isSealed = currentGame.gameFormat === 'sealed';

    return (
        <ul className='border-t border-gold-hair'>
            {players.map((player) => {
                const playerIsMe = player.name === user?.username;
                const deck = player.deck;

                return (
                    <li
                        key={player.name}
                        className='flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gold-hair px-0.5 py-3'
                    >
                        <span className='flex min-w-[min(100%,11rem)] flex-1 items-center gap-2.5'>
                            <UserAvatar username={player.name} avatar={player.avatar} />
                            <span className={`truncate ${getRoleClass(player.role)}`}>
                                {player.name}
                            </span>
                            <BotTag role={player.role} />
                            {player.name === currentGame.owner && (
                                <span className='text-xs text-ink-faint'>{t('Host')}</span>
                            )}
                            {user && !playerIsMe && (
                                <Button
                                    isIconOnly
                                    size='sm'
                                    variant='ghost'
                                    aria-label={t('Report {{name}}', { name: player.name })}
                                    className='h-6 w-6 min-w-6 text-ink-faint'
                                    onPress={() => onReportPlayer(player.name)}
                                >
                                    <Icon icon={faFlag} />
                                </Button>
                            )}
                        </span>
                        {playerIsMe && !isSealed ? (
                            <span className='flex min-w-0 flex-wrap items-center gap-2'>
                                {deck?.selected && deck.status && (
                                    <DeckStatus status={deck.status} />
                                )}
                                <Button
                                    size='sm'
                                    variant={deck?.selected ? 'tertiary' : 'primary'}
                                    className='max-w-full'
                                    onPress={onSelectDeck}
                                >
                                    <span className='truncate'>
                                        {deck?.selected ? deck.name : t('Choose a deck')}
                                    </span>
                                </Button>
                            </span>
                        ) : deck?.selected ? (
                            <span className='flex items-center gap-2 text-sm text-ink-dim'>
                                {playerIsMe && t('Sealed deck selected')}
                                {deck.status && <DeckStatus status={deck.status} />}
                            </span>
                        ) : (
                            <span className='text-sm text-ink-faint'>{t('Choosing a deck')}</span>
                        )}
                        {deck?.selected && <DeckRecord className='w-full' record={deck.record} />}
                    </li>
                );
            })}
            {Array.from({ length: openSeats }, (_, index) => (
                <li
                    key={`open-${index}`}
                    className='flex items-center gap-2.5 border-b border-gold-hair px-0.5 py-3 text-sm italic text-ink-faint'
                >
                    <span
                        aria-hidden
                        className='size-10 shrink-0 rounded-full border border-dashed border-gold-line'
                    />
                    {t('Open seat')}
                </li>
            ))}
        </ul>
    );
};

export default PendingGamePlayers;
