import React, { useLayoutEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import Card from './Card';
import { boardRescaleEvent } from './Adaptive/useBoardLayout';

const sizeScales = { small: 0.6, normal: 1, large: 1.4, 'x-large': 2 };
const cardGap = 7;
const leastShrink = 0.7;

const scaleOf = (el, fallback) => {
    const value = el && parseFloat(getComputedStyle(el).getPropertyValue('--fit'));
    return Number.isFinite(value) && value > 0 ? value : fallback;
};

const useFittedCards = (areaRef, enabled, baseWidth, fallback) => {
    const [fitted, setFitted] = useState(null);
    useLayoutEffect(() => {
        const area = areaRef.current?.parentElement;
        if (!enabled || !area) {
            return;
        }
        const measure = () => {
            const fit = scaleOf(area, fallback);
            const slots =
                Math.floor((area.clientWidth / ((baseWidth + cardGap) * fit)) * 100) / 100;
            setFitted((current) =>
                current?.fit === fit && current?.slots === slots ? current : { fit, slots }
            );
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(area);
        window.addEventListener(boardRescaleEvent, measure);
        return () => {
            observer.disconnect();
            window.removeEventListener(boardRescaleEvent, measure);
        };
    }, [areaRef, enabled, baseWidth, fallback]);
    return fitted;
};

const SquishableCardPanel = (props) => {
    const { i18n } = useTranslation();
    const cards = props.cards || [];
    const areaRef = useRef(null);
    const scale = sizeScales[props.cardSize] ?? 1;
    const baseWidth = props.halfSize ? 75 : 65;
    const baseHeight = props.halfSize ? 75 * 0.875 : 91;
    const fitted = useFittedCards(areaRef, props.fitWidth, baseWidth, scale);
    const shrink =
        props.fitWidth && fitted && cards.length > fitted.slots
            ? Math.max(leastShrink, fitted.slots / cards.length)
            : 1;
    const maxCards =
        props.fitWidth && fitted
            ? Math.min(Math.max(1, fitted.slots / shrink), props.maxCards)
            : props.maxCards;
    const unit = (px) => `calc(${px}px * var(--fit, ${scale}))`;

    const needsSquish = cards.length > maxCards + 0.01;
    const hasMixOfVisibleCards =
        cards.some((card) => !!card.code) && cards.some((card) => !card.code);
    const sortedCards =
        props.groupVisibleCards && hasMixOfVisibleCards
            ? [...cards].sort((a, b) => (a.facedown && !b.facedown ? -1 : 1))
            : cards;

    // Squished, each card after the first moves along by an equal share of what is left of the panel's width
    const shown = Math.max(1, Math.min(maxCards, cards.length));
    const panelWidth = `calc(${unit(baseWidth + cardGap)} * ${shown})`;
    const along = (index) =>
        `calc((${panelWidth} - ${unit(baseWidth)} - ${cardGap}px) * ${
            index / Math.max(1, cards.length - 1)
        })`;

    const renderedCards = sortedCards.map((card, index) => (
        <Card
            key={card.uuid}
            card={card}
            cardBack={props.cardBack}
            disableMouseOver={false}
            canDrag={props.manualMode}
            halfSize={props.halfSize}
            onClick={props.onCardClick}
            onMouseOver={props.onMouseOver}
            onMouseOut={props.onMouseOut}
            size={props.cardSize}
            style={needsSquish ? { left: along(index) } : undefined}
            language={i18n.language}
            hasActiveHouse={props.hasActiveHouse}
            isMe={props.isMe}
            isSpectating={props.isSpectating}
            source={props.source}
        />
    ));

    const className = classNames('squishable-card-panel', props.className, {
        [props.cardSize]: props.cardSize !== 'normal',
        halfSize: props.halfSize,
        squish: needsSquish
    });

    const style = {
        width: props.fitWidth
            ? `min(100%, calc(${unit(baseWidth + cardGap)} * ${Math.max(
                  1,
                  Math.min(props.maxCards, cards.length || props.maxCards)
              )}))`
            : `calc(${unit(baseWidth + cardGap)} * ${Math.min(props.maxCards, cards.length || 5)})`,
        height: unit(baseHeight),
        ...(shrink < 1 ? { '--fit': fitted.fit * shrink } : {}),
        ...(props.style || {})
    };

    return (
        <div ref={areaRef} className={className} style={style}>
            {props.title && (
                <div className='panel-header'>{`${props.title} (${renderedCards.length})`}</div>
            )}
            {renderedCards}
        </div>
    );
};

SquishableCardPanel.displayName = 'SquishableCardPanel';
SquishableCardPanel.propTypes = {
    cardBack: PropTypes.node,
    cardSize: PropTypes.string,
    cards: PropTypes.array,
    className: PropTypes.string,
    fitWidth: PropTypes.bool,
    groupVisibleCards: PropTypes.bool,
    halfSize: PropTypes.bool,
    manualMode: PropTypes.bool,
    maxCards: PropTypes.number,
    onCardClick: PropTypes.func,
    onMouseOut: PropTypes.func,
    onMouseOver: PropTypes.func,
    hasActiveHouse: PropTypes.bool,
    isMe: PropTypes.bool,
    isSpectating: PropTypes.bool,
    source: PropTypes.string,
    style: PropTypes.object,
    title: PropTypes.string
};

export default SquishableCardPanel;
