import { canDrag, canDrop } from '../../client/Components/GameBoard/dropTargets.js';

describe('dropTargets', function () {
    const playable = { uuid: 'a', canPlay: true };
    const unplayable = { uuid: 'b', canPlay: false };

    it('lets a playable card be dragged from hand outside manual mode', function () {
        expect(canDrag(playable, 'hand', false)).toBe(true);
        expect(canDrag(unplayable, 'hand', false)).toBe(false);
        expect(canDrag(playable, 'play area', false)).toBe(false);
    });

    it('lets any card in a known pile be dragged in manual mode', function () {
        expect(canDrag(unplayable, 'discard', true)).toBe(true);
        expect(canDrag(unplayable, 'underneath', true)).toBe(false);
    });

    it('only plays or discards from hand outside manual mode', function () {
        const drop = (target, card = playable) =>
            canDrop({ card, source: 'hand', target, manualMode: false });

        expect(drop('play area')).toBe(true);
        expect(drop('discard')).toBe(true);
        expect(drop('archives')).toBe(false);
        expect(drop('play area', unplayable)).toBe(false);
    });

    it('moves between piles in manual mode, never onto the same pile', function () {
        const drop = (source, target) =>
            canDrop({ card: unplayable, source, target, manualMode: true });

        expect(drop('discard', 'archives')).toBe(true);
        expect(drop('purged', 'hand')).toBe(true);
        expect(drop('discard', 'discard')).toBe(false);
        expect(drop('discard', 'underneath')).toBe(false);
    });

    it('drags a creature in play to reap, fight a listed creature or use its action', function () {
        const creature = { uses: { reap: true, fight: ['enemy'], action: false, unstun: false } };
        const drop = (target, at) =>
            canDrop({ card: creature, source: 'play area', target, at, manualMode: false });

        expect(canDrag(creature, 'play area', false)).toBe(true);
        expect(drop('reap')).toBe(true);
        expect(drop('fight', 'enemy')).toBe(true);
        expect(drop('fight', 'other')).toBe(false);
        expect(drop('action')).toBe(false);
        expect(drop('hand')).toBe(false);
    });

    it('drags a stunned creature to reap to remove its stun', function () {
        const stunned = { uses: { reap: false, fight: [], action: false, unstun: true } };

        expect(canDrop({ card: stunned, source: 'play area', target: 'reap' })).toBe(true);
    });
});
