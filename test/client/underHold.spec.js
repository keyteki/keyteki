import { createUnderHold } from '../../client/Components/GameBoard/underHold';

describe('createUnderHold', function () {
    let armed;
    let hold;

    beforeEach(function () {
        vi.useFakeTimers();
        armed = [];
        hold = createUnderHold({
            onArm: (uuid) => armed.push(uuid),
            config: { delay: 500, tolerance: 6 }
        });
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it('arms a card once held still over it', function () {
        hold.track({ x: 10, y: 10 }, 'a');
        vi.advanceTimersByTime(499);
        expect(armed.at(-1)).toBe(null);
        hold.track({ x: 13, y: 12 }, 'a');
        vi.advanceTimersByTime(1);
        expect(armed.at(-1)).toBe('a');
    });

    it('starts again when moved, or over another card', function () {
        hold.track({ x: 10, y: 10 }, 'a');
        vi.advanceTimersByTime(400);
        hold.track({ x: 30, y: 10 }, 'a');
        vi.advanceTimersByTime(400);
        expect(armed.at(-1)).toBe(null);
        hold.track({ x: 30, y: 10 }, 'b');
        vi.advanceTimersByTime(500);
        expect(armed.at(-1)).toBe('b');
    });

    it('disarms when reset', function () {
        hold.track({ x: 10, y: 10 }, 'a');
        vi.advanceTimersByTime(500);
        hold.reset();
        expect(armed.at(-1)).toBe(null);
        vi.advanceTimersByTime(1000);
        expect(armed.at(-1)).toBe(null);
    });
});
