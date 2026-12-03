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
});
