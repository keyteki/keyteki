import { defaultHud, normalizeHud } from '../../client/hud.js';

describe('normalizeHud', function () {
    let stored;

    beforeEach(function () {
        stored = {};
        globalThis.window = {
            localStorage: { getItem: (key) => stored[key] ?? null }
        };
    });

    afterEach(function () {
        delete globalThis.window;
    });

    it('starts from the defaults', function () {
        expect(normalizeHud(undefined)).toEqual(defaultHud);
    });

    it('takes what this device and the old card size were set to before', function () {
        stored['keyteki-interface-size'] = 'large';
        stored['keyteki-animations'] = 'off';
        expect(normalizeHud({ cardSize: 'small' })).toEqual({
            ...defaultHud,
            cards: 0.8,
            interface: 1.2,
            animations: false
        });
    });

    it('prefers the saved settings, kept within range', function () {
        stored['keyteki-animations'] = 'off';
        expect(
            normalizeHud({
                cardSize: 'small',
                hud: { cards: 5, interface: 0.9, animations: true, keyboardShortcuts: 'no' }
            })
        ).toEqual({ ...defaultHud, cards: 2, interface: 0.9 });
    });
});
