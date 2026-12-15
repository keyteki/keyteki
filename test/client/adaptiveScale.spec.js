import {
    card,
    classifyLayout,
    computeScales,
    halfCard,
    promptRoomOf,
    settleScale,
    showsTide,
    stackPeek,
    stackPeeks,
    stripExtraUnits,
    widestRowUnits
} from '../../client/Components/GameBoard/Adaptive/adaptiveScale.js';

const creatures = (count, exhausted = 0) =>
    Array.from({ length: count }, (_, index) => ({
        type: 'creature',
        exhausted: index < exhausted
    }));
const player = (cardsInPlay) => ({ cardPiles: { cardsInPlay } });

describe('classifyLayout', function () {
    it('tells portrait phones, landscape phones and the rest apart', function () {
        expect(classifyLayout({ width: 390, height: 844 })).toBe('narrow');
        expect(classifyLayout({ width: 844, height: 390 })).toBe('short');
        expect(classifyLayout({ width: 1440, height: 852 })).toBe('wide');
        expect(classifyLayout({ width: 820, height: 1180 })).toBe('narrow');
    });

    it('keeps the mode it has near a boundary', function () {
        expect(classifyLayout({ width: 1000, height: 580 })).toBe('wide');
        expect(classifyLayout({ width: 1000, height: 580 }, 'short')).toBe('short');
        expect(classifyLayout({ width: 1000, height: 610 }, 'short')).toBe('wide');
    });

    it('keeps the last mode while the board has no size', function () {
        expect(classifyLayout({ width: 0, height: 0 }, 'short')).toBe('short');
        expect(classifyLayout(undefined)).toBe('wide');
    });
});

describe('widestRowUnits', function () {
    it('counts the widest row on either side, an exhausted card as wide as it is tall', function () {
        const players = [player([...creatures(3), { type: 'artifact' }]), player(creatures(4, 2))];
        expect(widestRowUnits(players)).toBeCloseTo(2 + 2 * (91 / 65));
    });

    it('counts artifacts and creatures as separate rows', function () {
        const artifacts = Array.from({ length: 5 }, () => ({ type: 'artifact' }));
        expect(widestRowUnits([player([...artifacts, ...creatures(2)])])).toBe(5);
    });
});

describe('stripExtraUnits and showsTide', function () {
    it('counts prophecies and a token card on the busiest side', function () {
        const plain = { cardPiles: {} };
        const both = { prophecyCards: [{}, {}], tokenCard: {} };
        expect(stripExtraUnits([plain, plain])).toBe(0);
        expect(stripExtraUnits([plain, both])).toBeCloseTo(1.45);
        expect(stripExtraUnits([{ tokenCard: {} }])).toBeCloseTo(0.35);
    });

    it('shows the tide when either deck needs it', function () {
        expect(showsTide([{ stats: {} }, { stats: { tideRequired: true } }])).toBe(true);
        expect(showsTide([{ stats: {} }, undefined])).toBe(false);
    });
});

describe('stackPeeks', function () {
    const upgraded = (count, extra = {}) => ({
        type: 'creature',
        upgrades: Array.from({ length: count }, () => ({ type: 'upgrade' })),
        ...extra
    });

    it('counts the most upgrades above and any cards underneath in each row, on both sides', function () {
        const mine = player([upgraded(2), upgraded(1, { childCards: [{}] }), { type: 'artifact' }]);
        const theirs = player([upgraded(1), upgraded(1)]);
        expect(stackPeeks([mine, theirs])).toBe(4);
    });

    it('takes the busiest of creatures and artifacts when they share a line', function () {
        const both = player([upgraded(1), { type: 'artifact', childCards: [{}] }]);
        expect(stackPeeks([both])).toBe(2);
        expect(stackPeeks([both], true)).toBe(2);
        expect(
            stackPeeks([player([upgraded(2), { type: 'artifact', upgrades: [{}] }])], true)
        ).toBe(2);
    });

    it('counts a taunting creature as raised by one', function () {
        expect(stackPeeks([player([upgraded(2, { taunt: true })])])).toBe(3);
        expect(stackPeeks([player([upgraded(0, { taunt: true })])])).toBe(1);
    });

    it('counts nothing for a board without stacks', function () {
        expect(stackPeeks([player(creatures(3)), undefined])).toBe(0);
    });
});

describe('computeScales', function () {
    const phone = { mode: 'narrow', width: 390, height: 640 };

    it('grows cards to fill a roomy board, up to the mode maximum', function () {
        const roomy = computeScales({ mode: 'wide', width: 1100, height: 760, widestRow: 3 });
        expect(roomy.card).toBeGreaterThan(1);
        expect(roomy.card).toBeLessThanOrEqual(1.5);
        expect(roomy.pile).toBe(roomy.card);
    });

    it('shrinks cards for a wide row, but not below the minimum, where the row overlaps instead', function () {
        const few = computeScales({ ...phone, widestRow: 3 });
        const many = computeScales({ ...phone, widestRow: 7 });
        const crowded = computeScales({ ...phone, widestRow: 14 });
        expect(many.card).toBeLessThan(few.card);
        expect(crowded.card).toBe(0.75);
    });

    it('draws piles smaller than cards on phones', function () {
        const scales = computeScales({ ...phone, widestRow: 3 });
        expect(scales.pile).toBeLessThan(scales.card);
    });

    it('makes room in the strip for prophecies and a token card', function () {
        const plain = computeScales({ mode: 'wide', width: 700, height: 900, widestRow: 2 });
        const shared = computeScales({
            mode: 'wide',
            width: 700,
            height: 900,
            widestRow: 2,
            stripExtra: 1.45
        });
        expect(shared.pile).toBeLessThan(plain.pile);
    });

    it('makes room for the tide: across the midline in portrait, beside the rows elsewhere', function () {
        const portrait = { ...phone, widestRow: 3 };
        expect(computeScales({ ...portrait, tide: true }).card).toBeLessThanOrEqual(
            computeScales(portrait).card
        );
        const wide = { mode: 'wide', width: 900, height: 900, widestRow: 8 };
        expect(computeScales({ ...wide, tide: true }).card).toBeLessThan(computeScales(wide).card);
    });

    it('keeps room beside the rows for the desktop prompt', function () {
        expect(promptRoomOf('narrow', 390)).toBe(0);
        expect(promptRoomOf('wide', 1440)).toBeCloseTo(18 * 16 * 1.15);
        const wide = { mode: 'wide', width: 1100, height: 900, widestRow: 8 };
        expect(
            computeScales({ ...wide, promptRoom: promptRoomOf('wide', 1440) }).card
        ).toBeLessThan(computeScales(wide).card);
    });

    it('applies the card size setting', function () {
        const normal = computeScales({ ...phone, widestRow: 3 });
        const large = computeScales({ ...phone, widestRow: 3, cardScale: 1.2 });
        expect(large.card).toBeGreaterThan(normal.card);
    });

    it('fits half size cards in play with a full size hand and piles', function () {
        const full = computeScales({ ...phone, widestRow: 3 });
        const half = computeScales({ ...phone, widestRow: 3, halfSize: true });
        expect(half.card).toBeGreaterThan(full.card);
        expect(half.overflows).toBe(false);

        const freeHeight = phone.height - 64;
        const heightAtScaleOne = 4 * halfCard.height + 2 * stackPeek + (2 * 0.7 + 1) * card.height;
        expect(half.card * heightAtScaleOne).toBeLessThanOrEqual(freeHeight);
        expect((half.card + 0.05) * heightAtScaleOne).toBeGreaterThan(freeHeight);
    });

    it('draws a hand in the strip at the size of the piles beside it', function () {
        for (const scales of [
            computeScales({ mode: 'wide', width: 1100, height: 900, widestRow: 8, cardScale: 1.4 }),
            computeScales({ mode: 'short', width: 800, height: 400, widestRow: 4 })
        ]) {
            expect(scales.hand).toBe(scales.pile);
        }
    });

    it('keeps room for the first upgrades, and shrinks cards for more', function () {
        const board = { mode: 'wide', width: 1400, height: 700, widestRow: 3 };
        const none = computeScales(board);
        expect(computeScales({ ...board, stacks: { rows: 2, line: 2 } }).card).toBe(none.card);
        expect(computeScales({ ...board, stacks: { rows: 8, line: 4 } }).card).toBeLessThan(
            none.card
        );
    });

    it('keeps shrinking cards for stacks taller than a card', function () {
        const board = { mode: 'wide', width: 1400, height: 700, widestRow: 3 };
        expect(computeScales({ ...board, stacks: { rows: 16, line: 8 } }).card).toBeLessThan(
            computeScales({ ...board, stacks: { rows: 8, line: 4 } }).card
        );
    });

    it('counts upgrades along the shared line in phone landscape', function () {
        const board = { mode: 'short', width: 800, height: 400, widestRow: 2 };
        expect(computeScales({ ...board, stacks: { rows: 8, line: 2 } }).card).toBe(
            computeScales(board).card
        );
    });

    it('fits to steps of 0.05', function () {
        const { card, pile, hand } = computeScales({ ...phone, widestRow: 5 });
        for (const scale of [card, pile, hand]) {
            expect(Math.round(scale * 100) % 5).toBe(0);
        }
    });
});

describe('settleScale', function () {
    it('shrinks at once, but grows only by a clear step', function () {
        expect(settleScale(1, 0.9)).toBe(0.9);
        expect(settleScale(1, 1.05)).toBe(1);
        expect(settleScale(1, 1.1)).toBe(1.1);
        expect(settleScale(undefined, 0.8)).toBe(0.8);
    });
});
