import { getAnimations, interfaceScaleOf, setAnimations } from '../../client/hud.js';

describe('interfaceScaleOf', function () {
    it('maps each interface size to a scale', function () {
        expect(interfaceScaleOf('small')).toBe(0.85);
        expect(interfaceScaleOf('normal')).toBe(1);
        expect(interfaceScaleOf('large')).toBe(1.2);
    });

    it('falls back to the normal size', function () {
        expect(interfaceScaleOf('huge')).toBe(1);
        expect(interfaceScaleOf(undefined)).toBe(1);
    });
});

describe('animations setting', function () {
    let stored;

    beforeEach(function () {
        stored = {};
        globalThis.window = {
            localStorage: {
                getItem: (key) => stored[key] ?? null,
                setItem: (key, value) => (stored[key] = value),
                removeItem: (key) => delete stored[key]
            }
        };
    });

    afterEach(function () {
        delete globalThis.window;
    });

    it('is on unless turned off, and keeps nothing when on', function () {
        expect(getAnimations()).toBe(true);

        setAnimations(false);
        expect(getAnimations()).toBe(false);

        setAnimations(true);
        expect(getAnimations()).toBe(true);
        expect(stored).toEqual({});
    });
});
