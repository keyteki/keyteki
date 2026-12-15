const thresholds = { narrowAspect: 0.9, narrowWidth: 900, shortHeight: 560 };
const hysteresis = { aspect: 0.05, px: 40 };

export const tokenPeek = 0.35;
const gapUnits = 0.1;
const tidePillHeight = 28;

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

// The desktop prompt's room beside the play areas, as --board-prompt-width in tailwind.css
export const promptRoomOf = (mode, viewportWidth, rem = 16) =>
    mode === 'wide' ? Math.min(Math.max(12 * rem, viewportWidth * 0.2), 18 * rem) * 1.15 : 0;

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

// In card widths at pile scale: what a player's strip holds beyond the identity, hand and piles
export const stripExtraUnits = (players) => {
    let widest = 0;
    for (const player of players || []) {
        const prophecies = player?.prophecyCards?.length > 0 ? 1 + gapUnits : 0;
        const token = player?.tokenCard ? tokenPeek : 0;
        widest = Math.max(widest, prophecies + token);
    }
    return widest;
};

// px at scale 1, as each upgrade above a card and the cards underneath it show
export const stackPeek = 15;
// In peeks, room kept whether or not there are any, so the first upgrades don't shrink the cards
const minStackPeeks = 2;

// In peeks: how far a card and its upgrades reach above the row, a taunting creature on the near side being raised by one
export const upgradeRise = (inPlay, raisedByTaunt = true) => {
    const upgrades = inPlay.upgrades?.length || 0;
    return raisedByTaunt && inPlay.taunt ? upgrades + 1 : upgrades;
};

// In peeks: what the rows of both sides take beyond a card each, for upgrades above and cards underneath
export const stackPeeks = (players, inline = false) => {
    let peeks = 0;
    for (const player of players || []) {
        const rows = {};
        for (const inPlay of player?.cardPiles?.cardsInPlay || []) {
            const name = inline ? 'line' : rowOf(inPlay);
            const row = (rows[name] = rows[name] || { above: 0, below: 0 });
            row.above = Math.max(row.above, upgradeRise(inPlay));
            row.below = Math.max(row.below, inPlay.childCards?.length > 0 ? 1 : 0);
        }
        peeks += Object.values(rows).reduce((sum, row) => sum + row.above + row.below, 0);
    }
    return peeks;
};

export const showsTide = (players) => (players || []).some((player) => player?.stats?.tideRequired);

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
    cardScale = 1,
    halfSize = false,
    stripExtra = 0,
    tide = false,
    promptRoom = 0,
    stacks = { rows: 0, line: 0 }
}) => {
    const budget = budgets[mode] || budgets.wide;
    // Only cards in play are drawn half size; the hand and piles stay full cards
    const playCard = halfSize ? halfCard : card;
    const size = cardScale;
    const freeWidth = width - 16;
    // The tide is a pill across the midline in portrait, and a card beside the rows elsewhere
    const tidePill = tide && mode === 'narrow';
    const tideWidth = tide && !tidePill ? card.height * budget.pileRatio : 0;
    const freeHeight = height - budget.fixed - (tidePill ? tidePillHeight : 0);
    const strip = budget.strip > 0 ? budget.strip + stripExtra : 0;

    const peeks = Math.max(budget.inline ? stacks.line : stacks.rows, minStackPeeks);
    const heightAtScaleOne =
        budget.rows.play * playCard.height +
        peeks * stackPeek +
        (budget.rows.pile * budget.pileRatio + budget.rows.hand * budget.handRatio) * card.height;
    const heightFit = freeHeight / heightAtScaleOne;
    const stripFit =
        strip > 0 ? (freeWidth - strip * gap) / (strip * budget.pileRatio * card.width) : Infinity;
    // Creatures and artifacts share one line in phone landscape
    const rowCards = budget.inline ? widestRow * 1.6 : widestRow;
    const rowTide = widestRow > 0 ? tideWidth : 0;
    const rowItems = rowCards + (rowTide > 0 ? tideWidth / card.width : 0);
    const rowWidth = freeWidth - promptRoom;
    const rowFit =
        rowCards > 0
            ? (rowWidth - rowItems * gap) / (rowCards * playCard.width + rowTide)
            : Infinity;

    const stripLimit = budget.pilesAtCardSize ? stripFit : Infinity;
    const fitted = Math.min(budget.max, heightFit, stripLimit, Math.max(rowFit, budget.min)) * size;
    const scale = toStep(clamp(fitted, absoluteMin, budget.max * Math.max(1, size)));
    const pileFit = Math.min(scale * budget.pileRatio, stripFit * budget.pileRatio);
    const pile = toStep(Math.max(pileFit, absoluteMin));

    return {
        card: scale,
        pile,
        // Without a row of its own, the hand sits in the strip beside the piles and is drawn at their size
        hand:
            budget.rows.hand === 0 ? pile : toStep(Math.max(scale * budget.handRatio, absoluteMin)),
        overflows: scale > heightFit + step
    };
};

// Cards coming and going grow the board's cards only by a clear step, so they don't shrink and grow back as rows change
export const settleScale = (current, next) =>
    current === undefined || current === null || next < current || next - current >= step * 2 - 1e-9
        ? next
        : current;
