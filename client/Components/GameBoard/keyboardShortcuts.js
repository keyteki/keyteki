export const shortcutList = [
    { keys: ['1', '9'], description: 'Press the prompt button with that number' },
    { keys: ['Space'], description: 'Done or Pass' },
    { keys: ['E'], description: 'End your turn' },
    { keys: ['Enter'], description: 'Open and type in the game chat' },
    { keys: ['Esc'], description: 'Leave the chat box' },
    { keys: ['?'], description: 'Show the keyboard shortcuts' }
];

const overlaySelector = '[role="dialog"], [role="menu"], [role="listbox"]';

const isEditable = (element) =>
    !!element &&
    (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));

const isInteractive = (element) =>
    !!element?.closest?.('button, a[href], [role="button"], [role="option"]');

// Space and Enter already press a focused button, so they are left alone there
export const isShortcutEvent = (event, doc = document) => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey) {
        return false;
    }
    if (isEditable(event.target) || doc?.querySelector(overlaySelector)) {
        return false;
    }
    return !((event.key === ' ' || event.key === 'Enter') && isInteractive(event.target));
};

// Ending the turn can't be taken back, so it has its own key and a run of Space presses can't reach it
export const endsTurn = (button) => button.text === 'End Turn';

export const isDone = (button) =>
    !endsTurn(button) &&
    (button.arg === 'done' || button.arg === 'pass' || ['Done', 'Pass'].includes(button.text));

// Digits use the physical key, so they work on layouts such as AZERTY where the top row needs Shift
const digitOf = (event) => {
    const match = /^(?:Digit|Numpad)([1-9])$/.exec(event.code || '');
    return match ? Number(match[1]) : null;
};

const isKey = (event, letter) => event.key?.toLowerCase() === letter;

export const isPromptShortcutKey = (event) =>
    digitOf(event) !== null || isKey(event, 'e') || event.key === ' ';

const numbered = (buttons) =>
    buttons.reduce(
        (indexes, button, index) => (button.endsTurn ? indexes : [...indexes, index]),
        []
    );

export const promptButtonIndex = (event, buttons) => {
    const digit = digitOf(event);
    if (digit !== null) {
        return numbered(buttons)[digit - 1] ?? -1;
    }
    if (isKey(event, 'e')) {
        return buttons.findIndex((button) => button.endsTurn);
    }
    if (event.key === ' ') {
        return buttons.findIndex((button) => button.done && !button.cancel);
    }
    return -1;
};

export const shortcutLabels = (buttons) => {
    const order = numbered(buttons);
    return buttons.map((button, index) => {
        if (button.endsTurn) {
            return 'E';
        }
        const position = order.indexOf(index);
        return position < 9 ? String(position + 1) : undefined;
    });
};
