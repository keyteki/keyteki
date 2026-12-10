const { sanitizeHud } = require('../../server/hudSettings');

describe('sanitizeHud', function () {
    it('keeps sizes in range and toggles that are booleans', function () {
        expect(
            sanitizeHud({
                cards: 9,
                interface: 0.123,
                animations: false,
                overlays: 'no',
                keyboardShortcuts: true,
                other: 1
            })
        ).toEqual({ cards: 2, interface: 0.7, animations: false, keyboardShortcuts: true });
    });

    it('gives nothing for nothing worth keeping', function () {
        expect(sanitizeHud(undefined)).toBe(null);
        expect(sanitizeHud({ cards: 'large' })).toBe(null);
    });
});
