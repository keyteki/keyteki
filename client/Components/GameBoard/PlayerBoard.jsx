import classNames from 'classnames';
import PropTypes from 'prop-types';
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import Card from './Card';
import Droppable from './Droppable';
import { stackPeek, upgradeRise } from './Adaptive/adaptiveScale';
import { boardRescaleEvent } from './Adaptive/useBoardLayout';
import { useRenderCount } from '../../perf';

const maxOverlap = 0.6;

// The row never wraps: cards overlap until 40% of each shows, and then the row scrolls
const useRowOverlap = (rowRef, count) => {
    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row) {
            return;
        }
        const measure = () => {
            const cards = [...row.children];
            row.style.setProperty('--row-overlap', '0px');
            delete row.dataset.scrolls;
            const natural = row.scrollWidth;
            const room = row.clientWidth;
            const cardWidth = cards[0]?.getBoundingClientRect().width ?? 0;
            if (cards.length < 2 || natural <= room || cardWidth === 0) {
                return;
            }
            const needed = (natural - room) / (cards.length - 1);
            const overlap = Math.min(needed, cardWidth * maxOverlap);
            row.style.setProperty('--row-overlap', `${Math.ceil(overlap)}px`);
            if (needed > overlap) {
                row.dataset.scrolls = '';
            }
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(row);
        window.addEventListener(boardRescaleEvent, measure);
        return () => {
            observer.disconnect();
            window.removeEventListener(boardRescaleEvent, measure);
        };
    }, [rowRef, count]);
};

const CardRow = ({ name, cards, props, waiting }) => {
    const { t } = useTranslation();
    const rowRef = useRef(null);
    useRowOverlap(
        rowRef,
        [...cards, ...(waiting ? [waiting] : [])]
            .map((card) => `${card.uuid}:${!!card.exhausted}`)
            .join()
    );

    const nearSide = props.rowDirection === 'default';
    const upgrades = Math.max(0, ...cards.map((card) => upgradeRise(card, nearSide)));

    return (
        <div
            ref={rowRef}
            className={classNames('card-row', name, {
                [`deploy-${waiting?.deploying}`]: waiting?.deploying
            })}
            data-row={name}
            style={
                upgrades > 0
                    ? { paddingTop: `calc(${upgrades * stackPeek}px * var(--fit, 1))` }
                    : undefined
            }
        >
            {cards.map((card) => (
                <Card
                    key={card.uuid}
                    cardBack={props.cardBack}
                    canDrag={props.manualMode}
                    card={card}
                    disableMouseOver={card.facedown && !card.code}
                    halfSize={props.user.settings.optionSettings.useHalfSizedCards}
                    isSpectating={props.isSpectating}
                    onClick={props.onCardClick}
                    onMenuItemClick={props.onMenuItemClick}
                    onMouseOut={props.onMouseOut}
                    onMouseOver={props.onMouseOver}
                    size={props.user.settings.cardSize}
                    hasActiveHouse={props.hasActiveHouse}
                    isMe={props.isMe}
                    source='play area'
                />
            ))}
            {waiting && (
                <div
                    className='pending-attachment'
                    data-pending-attachment=''
                    title={t(waiting.deploying ? 'Being deployed' : 'Being attached')}
                >
                    <Card
                        card={waiting}
                        cardBack={props.cardBack}
                        disableMouseOver={false}
                        halfSize={props.user.settings.optionSettings.useHalfSizedCards}
                        isSpectating
                        onMouseOut={props.onMouseOut}
                        onMouseOver={props.onMouseOver}
                        size={props.user.settings.cardSize}
                        source='play area'
                    />
                    <span className='pending-attachment-label'>
                        {t(waiting.deploying ? 'Deploying' : 'Attaching')}
                    </span>
                </div>
            )}
        </div>
    );
};

const PlayerBoard = (props) => {
    useRenderCount('PlayerBoard');
    const rows = useMemo(() => {
        const groupedCards = (props.cardsInPlay || []).reduce((group, card) => {
            (group[card.type] = group[card.type] || []).push(card);
            return group;
        }, {});

        const artifacts = groupedCards['artifact'] || [];
        const creatures = groupedCards['creature'] || [];
        const other = Object.keys(groupedCards)
            .filter((key) => !['artifact', 'creature'].includes(key))
            .flatMap((key) => groupedCards[key]);

        const ordered = [
            { name: 'creatures', cards: creatures },
            { name: 'artifacts', cards: artifacts },
            ...(other.length > 0 ? [{ name: 'other', cards: other }] : [])
        ];

        return props.rowDirection === 'reverse' ? ordered.reverse() : ordered;
    }, [props.cardsInPlay, props.rowDirection]);

    const className = classNames('player-board', {
        'our-side': props.rowDirection === 'default',
        player: props.isMe,
        inline: props.inline,
        'board-high-tide': props.tide === 'high',
        'board-low-tide': props.tide === 'low'
    });

    return (
        <div className={className} data-flip-owner={props.owner}>
            <Droppable
                source='play area'
                mine={props.isMe}
                creatureCount={
                    props.isMe
                        ? (rows.find((row) => row.name === 'creatures')?.cards.length ?? 0)
                        : 0
                }
            >
                {rows.map((row) => (
                    <CardRow
                        key={row.name}
                        name={row.name}
                        cards={row.cards}
                        props={props}
                        waiting={row.name === 'creatures' ? props.pendingAttachment : undefined}
                    />
                ))}
            </Droppable>
        </div>
    );
};

PlayerBoard.displayName = 'PlayerBoard';
PlayerBoard.propTypes = {
    cardsInPlay: PropTypes.array,
    hasActiveHouse: PropTypes.bool,
    inline: PropTypes.bool,
    manualMode: PropTypes.bool,
    isSpectating: PropTypes.bool,
    onCardClick: PropTypes.func,
    onMenuItemClick: PropTypes.func,
    onMouseOut: PropTypes.func,
    onMouseOver: PropTypes.func,
    owner: PropTypes.string,
    pendingAttachment: PropTypes.object,
    rowDirection: PropTypes.oneOf(['default', 'reverse']),
    tide: PropTypes.string,
    user: PropTypes.object
};

export default PlayerBoard;
