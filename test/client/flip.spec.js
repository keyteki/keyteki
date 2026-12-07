import {
    flipConfig,
    holdAfterReturns,
    keyframesFor,
    landingFrames,
    planFlip,
    scheduleFlip,
    sequenceDelays
} from '../../client/flip.js';

const card = (left, top, extra = {}) => ({
    el: { isConnected: true },
    left,
    top,
    width: 65,
    height: 91,
    source: 'play area',
    owner: 'test0',
    ...extra
});
const gone = (left, top, extra) => card(left, top, { el: { isConnected: false }, ...extra });
const pile = (source, extra) => ({ left: 500, top: 20, width: 20, height: 20, source, ...extra });

describe('planFlip', function () {
    it('plans nothing without a board from before', function () {
        expect(planFlip({ before: null, after: new Map([['a', card(0, 0)]]) })).toEqual([]);
    });

    it('moves a card that shifted, from where it was', function () {
        const plan = planFlip({
            before: new Map([['a', card(0, 0)]]),
            after: new Map([['a', card(80, 0)]])
        });

        expect(plan).toEqual([
            expect.objectContaining({ type: 'move', uuid: 'a', dx: -80, dy: 0, travel: false })
        ]);
    });

    it('leaves a card that stayed put', function () {
        const plan = planFlip({
            before: new Map([['a', card(10, 10)]]),
            after: new Map([['a', card(10.5, 10)]])
        });

        expect(plan).toEqual([]);
    });

    it('flies a card that changed zones', function () {
        const plan = planFlip({
            before: new Map([['a', card(0, 400, { source: 'hand' })]]),
            after: new Map([['a', card(100, 100)]])
        });

        expect(plan[0]).toMatchObject({
            type: 'move',
            travel: true,
            fromSource: 'hand',
            toSource: 'play area'
        });
    });

    it('flies a dropped card from where it was let go', function () {
        const plan = planFlip({
            before: new Map([['a', card(300, 300, { el: null, source: 'hand', carried: true })]]),
            after: new Map([['a', card(100, 100, { source: 'hand' })]])
        });

        expect(plan[0]).toMatchObject({ dx: 200, dy: 200, travel: true, fromSource: 'carried' });
    });

    it('brings a card out of the pile it was in, at the size of the pile', function () {
        const plan = planFlip({
            before: new Map([['b', card(0, 0)]]),
            after: new Map([
                ['b', card(0, 0)],
                ['a', card(100, 100, { source: 'hand' })]
            ]),
            pilesBefore: new Map([['a', pile('discard')]])
        });

        expect(plan).toEqual([
            expect.objectContaining({
                type: 'move',
                uuid: 'a',
                arrive: true,
                fromSource: 'discard',
                size: 20 / 91
            })
        ]);
    });

    it('draws a new card in hand from its owner’s deck', function () {
        const findDeck = (owner) => owner === 'test0' && pile('deck');
        const plan = planFlip({
            before: new Map([['b', card(0, 0)]]),
            after: new Map([
                ['b', card(0, 0)],
                ['a', card(100, 400, { source: 'hand' })]
            ]),
            findDeck
        });

        expect(plan[0]).toMatchObject({ uuid: 'a', arrive: true, fromSource: 'deck' });
    });

    it('fades in a card from nowhere it knows', function () {
        const plan = planFlip({
            before: new Map([['b', card(0, 0)]]),
            after: new Map([
                ['b', card(0, 0)],
                ['a', card(100, 100)]
            ])
        });

        expect(plan).toEqual([expect.objectContaining({ type: 'fade', uuid: 'a' })]);
    });

    it('sends a card that left the board into the pile it went to', function () {
        const plan = planFlip({
            before: new Map([['a', gone(100, 100)]]),
            after: new Map(),
            findPile: (uuid) => (uuid === 'a' ? pile('discard') : null)
        });

        expect(plan[0]).toMatchObject({ type: 'ghost', toSource: 'discard', returning: false });
        expect(plan[0].size).toBeCloseTo(20 / 91);
    });

    it('sends a card it cannot find to its owner’s deck, and fades one with no deck either', function () {
        const toDeck = planFlip({
            before: new Map([['a', gone(100, 100)]]),
            after: new Map(),
            findDeck: () => pile('deck')
        });
        const nowhere = planFlip({ before: new Map([['a', gone(100, 100)]]), after: new Map() });

        expect(toDeck[0]).toMatchObject({ type: 'ghost', returning: true });
        expect(nowhere[0]).toMatchObject({ type: 'exit' });
    });

    it('sends a dropped card into a pile as the copy that was carried', function () {
        const faceNode = {};
        const plan = planFlip({
            before: new Map([['a', card(300, 300, { el: null, faceNode, carried: true })]]),
            after: new Map(),
            findPile: () => pile('discard')
        });

        expect(plan[0]).toMatchObject({ type: 'ghost', faceNode, fromSource: 'carried' });
    });

    it('moves an upgrade with its creature, adding only its own move', function () {
        const plan = planFlip({
            before: new Map([
                ['c', card(0, 0)],
                ['u', card(0, -15, { parent: 'c' })]
            ]),
            after: new Map([
                ['c', card(80, 0)],
                ['u', card(80, -15, { parent: 'c' })]
            ])
        });

        expect(plan.map((item) => item.uuid)).toEqual(['c']);
    });
});

describe('scheduleFlip', function () {
    const traveller = (uuid, left) => ({
        type: 'move',
        uuid,
        travel: true,
        old: { left, top: 0 },
        now: { left, top: 300 },
        toSource: 'play area'
    });

    it('plays a single move straight away at full length', function () {
        const [item] = scheduleFlip([traveller('a', 0)]);

        expect(item).toMatchObject({ delay: 0, duration: flipConfig.duration });
    });

    it('takes longer over a card going into a pile', function () {
        const [item] = scheduleFlip([{ ...traveller('a', 0), type: 'ghost', toSource: 'discard' }]);

        expect(item.duration).toBe(flipConfig.pileDuration);
    });

    it('sends travellers one after another, left to right', function () {
        const scheduled = scheduleFlip([traveller('b', 200), traveller('a', 0)]);

        expect(scheduled.find((item) => item.uuid === 'a').delay).toBe(0);
        expect(scheduled.find((item) => item.uuid === 'b').delay).toBeGreaterThan(0);
    });

    it('keeps a long sequence within its limit', function () {
        const delays = sequenceDelays(20);

        expect(delays.at(-1) + flipConfig.duration).toBeLessThanOrEqual(flipConfig.maxSequence);
    });

    it('holds draws until cards returned to the deck have been shuffled in', function () {
        const returning = { type: 'ghost', travel: true, returning: true };
        const plan = [returning, { ...returning }, { ...traveller('a', 0), sequential: true }];

        expect(holdAfterReturns(plan)).toBeGreaterThan(0);
        expect(scheduleFlip(plan).at(-1).delay).toBe(holdAfterReturns(plan));
    });

    it('shifts a neighbour while the card that made room travels', function () {
        const arriving = { ...traveller('a', 100), old: { left: 100, top: 500 } };
        const other = { ...traveller('b', 300), old: { left: 300, top: 500 } };
        const neighbour = {
            type: 'move',
            uuid: 'n',
            travel: false,
            old: { left: 100, top: 300 },
            now: { left: 180, top: 300 },
            toSource: 'play area'
        };
        const scheduled = scheduleFlip([arriving, other, neighbour]);

        expect(scheduled.find((item) => item.uuid === 'n').duration).not.toBe(flipConfig.duration);
    });

    it('holds a creature destroyed in a fight, and the neighbours closing its gap wait for it', function () {
        const dying = {
            type: 'ghost',
            uuid: 'd',
            travel: true,
            old: { left: 100, top: 300 },
            now: { left: 600, top: 0 },
            fromSource: 'play area',
            toSource: 'discard'
        };
        const neighbour = {
            type: 'move',
            uuid: 'n',
            travel: false,
            old: { left: 200, top: 300 },
            now: { left: 100, top: 300 },
            toSource: 'play area'
        };
        const held = new Map([['d', { wait: 200, hide: 0 }]]);
        const scheduled = scheduleFlip([dying, neighbour], flipConfig, held);
        const leaving = scheduled.find((item) => item.uuid === 'd');

        expect(leaving.delay).toBeGreaterThan(200);
        expect(scheduled.find((item) => item.uuid === 'n').delay).toBe(leaving.delay);
    });

    it('holds a creature that leaves with nowhere to go', function () {
        const exit = { type: 'exit', uuid: 'd', old: { left: 0, top: 0 }, fromSource: 'play area' };
        const held = new Map([['d', { wait: 200, hide: 0 }]]);

        expect(scheduleFlip([exit], flipConfig, held)[0].delay).toBeGreaterThan(200);
    });
});

describe('keyframesFor', function () {
    it('starts a card where it was and ends it in place', function () {
        const frames = keyframesFor({ type: 'move', dx: 10, dy: -5 });

        expect(frames[0].transform).toBe('translate(10px, -5px)');
        expect(frames.at(-1).transform).toBe('translate(0, 0)');
    });

    it('grows a card from a pile’s size, fading it in as it leaves', function () {
        const frames = keyframesFor({ type: 'move', dx: 0, dy: 0, size: 0.25, arrive: true });

        expect(frames[0]).toMatchObject({ opacity: 0, transformOrigin: '0 0' });
        expect(frames[0].transform).toContain('scale(0.25)');
        expect(frames.at(-1).transform).toContain('scale(1)');
    });
});

describe('landingFrames', function () {
    it('keeps a travelling card above the others until it lands', function () {
        const frames = landingFrames({ type: 'move', travel: true });

        expect(frames[0].zIndex).toBe('205');
        expect(frames.at(-1).zIndex).toBe('200');
    });

    it('leaves cards that only shift', function () {
        expect(landingFrames({ type: 'move', travel: false })).toBe(null);
    });
});
