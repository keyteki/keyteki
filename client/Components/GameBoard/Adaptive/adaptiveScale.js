const thresholds = { narrowAspect: 0.9, narrowWidth: 900, shortHeight: 560 };
const hysteresis = { aspect: 0.05, px: 40 };

const isNarrow = ({ width, height }, slack) =>
    width / height < thresholds.narrowAspect + slack * hysteresis.aspect &&
    width < thresholds.narrowWidth + slack * hysteresis.px;
const isShort = ({ width, height }, slack) =>
    width >= height && height < thresholds.shortHeight + slack * hysteresis.px;
const modeTests = { narrow: isNarrow, short: isShort };

// A board near a boundary keeps the mode it has, so resizing across the line does not flip it back and forth
export const classifyLayout = (size, previous) => {
    if (!size?.width || !size?.height) {
        return previous ?? 'wide';
    }
    if (modeTests[previous]?.(size, 1)) {
        return previous;
    }

    const slack = previous ? -1 : 0;
    if (isNarrow(size, slack)) {
        return 'narrow';
    }
    if (isShort(size, slack)) {
        return 'short';
    }
    return 'wide';
};

export const hidesNavbar = (mode) => mode === 'narrow' || mode === 'short';

export const card = { width: 65, height: 91 };
export const halfCard = { width: 75, height: 75 * 0.875 };
const exhaustedWidth = card.height / card.width;

export const rowOf = (inPlay) => (inPlay.type === 'creature' ? 'creatures' : 'artifacts');

// In card widths: the widest row of cards in play on either side, an exhausted card being as wide as it is tall
export const widestRowUnits = (players, halfSize = false) => {
    let widest = 0;
    for (const player of players || []) {
        const rows = {};
        for (const inPlay of player?.cardPiles?.cardsInPlay || []) {
            const row = rowOf(inPlay);
            const width = inPlay.exhausted && !halfSize ? exhaustedWidth : 1;
            rows[row] = (rows[row] || 0) + width;
        }
        widest = Math.max(widest, ...Object.values(rows));
    }
    return widest;
};

export const cardSizes = { small: 0.8, normal: 1, large: 1.2, 'x-large': 1.4 };

// Per mode, fitted to the board's card area: rows (card heights at each scale), strip (card widths along a strip at
// pile scale) and fixed (px at any scale: the rows' padding and gaps). Keep these in step with BoardLayout's spacing,
// as too little room makes the board scroll.
const budgets = {
    narrow: {
        pileRatio: 0.7,
        handRatio: 1,
        min: 0.75,
        max: 1.6,
        rows: { play: 4, pile: 2, hand: 1 },
        strip: 8.5,
        fixed: 64
    },
    short: {
        pileRatio: 0.75,
        handRatio: 0.75,
        min: 0.6,
        max: 1.4,
        inline: true,
        rows: { play: 2, pile: 2, hand: 0 },
        strip: 0,
        fixed: 40
    },
    wide: {
        pileRatio: 1,
        handRatio: 1,
        min: 0.8,
        max: 1.5,
        rows: { play: 4, pile: 2, hand: 0 },
        strip: 7,
        pilesAtCardSize: true,
        fixed: 64
    }
};

const step = 0.05;
const absoluteMin = 0.35;
const gap = 6;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const toStep = (value) => Math.round(Math.floor(value / step + 1e-9) * step * 100) / 100;

export const computeScales = ({
    mode,
    width,
    height,
    widestRow = 0,
    cardSize = 'normal',
    halfSize = false
}) => {
    const budget = budgets[mode] || budgets.wide;
    const unit = halfSize ? halfCard : card;
    const size = cardSizes[cardSize] ?? 1;
    const freeWidth = width - 16;
    const freeHeight = height - budget.fixed;

    const heightUnits =
        budget.rows.play +
        budget.rows.pile * budget.pileRatio +
        budget.rows.hand * budget.handRatio;
    const heightFit = freeHeight / (heightUnits * unit.height);
    const stripFit =
        budget.strip > 0
            ? (freeWidth - budget.strip * gap) / (budget.strip * budget.pileRatio * unit.width)
            : Infinity;
    // Creatures and artifacts share one line in phone landscape
    const rowUnits = budget.inline ? widestRow * 1.6 : widestRow;
    const rowFit = rowUnits > 0 ? (freeWidth - rowUnits * gap) / (rowUnits * unit.width) : Infinity;

    const stripLimit = budget.pilesAtCardSize ? stripFit : Infinity;
    const fitted = Math.min(budget.max, heightFit, stripLimit, Math.max(rowFit, budget.min)) * size;
    const scale = toStep(clamp(fitted, absoluteMin, budget.max * Math.max(1, size)));
    const pileFit = Math.min(scale * budget.pileRatio, stripFit * budget.pileRatio);

    return {
        card: scale,
        pile: toStep(Math.max(pileFit, absoluteMin)),
        hand: toStep(Math.max(scale * budget.handRatio, absoluteMin))
    };
};

// Cards coming and going grow the board's cards only by a clear step, so they don't shrink and grow back as rows change
export const settleScale = (current, next) =>
    current === undefined || current === null || next < current || next - current >= step * 2 - 1e-9
        ? next
        : current;
