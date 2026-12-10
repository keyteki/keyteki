import { deckFrames, shuffleConfig } from '../../client/shuffle.js';

describe('deckFrames', function () {
    it('grows the deck towards the viewer and settles back to its size', function () {
        const frames = deckFrames();
        const offsets = frames.map((frame) => frame.offset);

        expect(frames[0].transform).toContain('scale(1)');
        expect(frames[1].transform).toContain(`scale(${shuffleConfig.grow})`);
        expect(frames.at(-1).transform).toContain('scale(1)');
        expect(offsets.every((offset, index) => index === 0 || offset >= offsets[index - 1])).toBe(
            true
        );
    });

    it('shakes from side to side', function () {
        const shakes = deckFrames().map(
            (frame) => frame.transform.match(/translateX\((-?[\d.]+)px/)[1]
        );

        expect(shakes).toContain('-3');
        expect(shakes).toContain('3');
    });
});
