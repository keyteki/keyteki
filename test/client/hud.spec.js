import { interfaceScaleOf } from '../../client/hud.js';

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
