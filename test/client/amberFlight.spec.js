import { planAmber } from '../../client/Components/GameBoard/amberFlight.js';

vi.mock('../../client/flip.js', () => ({ capturedCard: () => null, motionOff: () => true }));

const player = ({ amber = 0, keys = {}, inPlay = [], discard = [] } = {}) => ({
    stats: { amber, keyCost: 6, keys },
    cardPiles: { cardsInPlay: inPlay, discard }
});
const creature = (uuid, { amber = 0, exhausted = false } = {}) => ({
    uuid,
    exhausted,
    tokens: amber ? { amber } : {}
});

describe('planAmber', function () {
    it('flies a reap from the creature that reaped', function () {
        const before = { me: player({ inPlay: [creature('troll')] }), them: player() };
        const after = {
            me: player({ amber: 1, inPlay: [creature('troll', { exhausted: true })] }),
            them: player()
        };

        expect(planAmber(before, after)).toEqual([
            { from: { card: 'troll' }, to: { pool: 'me' }, count: 1 }
        ]);
    });

    it('flies a steal from one pool to the other', function () {
        const before = { me: player({ amber: 1 }), them: player({ amber: 4 }) };
        const after = { me: player({ amber: 3 }), them: player({ amber: 2 }) };

        expect(planAmber(before, after)).toEqual([
            { from: { pool: 'them' }, to: { pool: 'me' }, count: 2 }
        ]);
    });

    it('flies a capture onto the creature, and back when it is taken', function () {
        const before = { me: player({ inPlay: [creature('troll')] }), them: player({ amber: 3 }) };
        const captured = {
            me: player({ inPlay: [creature('troll', { amber: 2 })] }),
            them: player({ amber: 1 })
        };
        const freed = { me: player({ inPlay: [] }), them: player({ amber: 3 }) };

        expect(planAmber(before, captured)).toEqual([
            { from: { pool: 'them' }, to: { card: 'troll' }, count: 2 }
        ]);
        expect(planAmber(captured, freed)).toEqual([
            { from: { card: 'troll' }, to: { pool: 'them' }, count: 2 }
        ]);
    });

    it('flies the key cost into a forged key', function () {
        const before = { me: player({ amber: 7 }), them: player() };
        const after = { me: player({ amber: 1, keys: { red: true } }), them: player() };

        expect(planAmber(before, after)).toEqual([
            { from: { pool: 'me' }, to: { keys: 'me' }, count: 6 }
        ]);
    });

    it('flies bonus Æmber from the card just played', function () {
        const before = { me: player(), them: player() };
        const after = { me: player({ amber: 2, discard: [{ uuid: 'anger' }] }), them: player() };

        expect(planAmber(before, after)).toEqual([
            { from: { card: 'anger' }, to: { pool: 'me' }, count: 2 }
        ]);
    });

    it('flies nothing when it cannot tell where Æmber came from', function () {
        const before = { me: player(), them: player() };
        const after = { me: player({ amber: 1 }), them: player() };

        expect(planAmber(before, after)).toEqual([]);
    });
});
