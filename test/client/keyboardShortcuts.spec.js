import {
    endsTurn,
    isDone,
    isShortcutEvent,
    promptButtonIndex,
    shortcutLabels
} from '../../client/Components/GameBoard/keyboardShortcuts';

const shown = (buttons) =>
    buttons.map((button) => ({
        ...button,
        endsTurn: endsTurn(button),
        done: isDone(button),
        cancel: button.text === 'Cancel'
    }));

const key = (keyName, code, more = {}) => ({ key: keyName, code, target: null, ...more });
const noOverlay = { querySelector: () => null };

describe('keyboard shortcuts', () => {
    const mainPhase = shown([{ text: 'Play Troll' }, { text: 'End Turn', arg: 'done' }]);
    const selecting = shown([
        { text: 'Done', arg: 'done' },
        { text: 'Cancel', arg: 'cancel' }
    ]);

    it('numbers the buttons, but gives ending the turn its own key', () => {
        expect(shortcutLabels(mainPhase)).toEqual(['1', 'E']);
        expect(promptButtonIndex(key('1', 'Digit1'), mainPhase)).toBe(0);
        expect(promptButtonIndex(key('2', 'Digit2'), mainPhase)).toBe(-1);
        expect(promptButtonIndex(key('e', 'KeyE'), mainPhase)).toBe(1);
    });

    it('presses Done with Space, but never End Turn', () => {
        expect(promptButtonIndex(key(' ', 'Space'), selecting)).toBe(0);
        expect(promptButtonIndex(key(' ', 'Space'), mainPhase)).toBe(-1);
    });

    it('reads digits from the physical key', () => {
        expect(promptButtonIndex(key('&', 'Digit2'), selecting)).toBe(1);
    });

    it('leaves keys alone while typing, with a modifier, or over a dialog', () => {
        expect(isShortcutEvent(key('1', 'Digit1'), noOverlay)).toBe(true);
        expect(isShortcutEvent(key('1', 'Digit1', { ctrlKey: true }), noOverlay)).toBe(false);
        expect(
            isShortcutEvent(key('1', 'Digit1', { target: { tagName: 'INPUT' } }), noOverlay)
        ).toBe(false);
        expect(isShortcutEvent(key('1', 'Digit1'), { querySelector: () => ({}) })).toBe(false);
    });
});
