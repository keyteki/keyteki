import { createNextState } from '@reduxjs/toolkit';

// What the board shows for messages the server has not answered yet. Only what the client already knows the
// outcome of is predicted, and each prediction is dropped as soon as the server has handled its message, so a
// wrong guess lasts one round trip at most.
let pending = [];

export const predictions = {
    add(seq, prediction) {
        const added = [prediction].flat().filter(Boolean);
        if (added.length > 0) {
            pending = [...pending, ...added.map((one) => ({ ...one, seq }))];
        }
    },
    handled(count) {
        pending = pending.filter((prediction) => prediction.seq > count);
    },
    reset() {
        pending = [];
    },
    list: () => pending
};

const at = (root, path) => path.reduce((value, key) => value?.[key], root);

const cardPaths = (state, matches, root = ['players']) => {
    const found = [];
    const visit = (value, path) => {
        if (!value || typeof value !== 'object') {
            return;
        }
        if (value.uuid && matches(value)) {
            found.push(path);
        }
        for (const [key, child] of Object.entries(value)) {
            if (key !== 'messages' && child && typeof child === 'object') {
                visit(child, [...path, key]);
            }
        }
    };
    visit(at(state, root), root);
    return found;
};

const withUuid = (uuid) => (card) => card.uuid === uuid;

const findCard = (state, uuid) => {
    const [path] = cardPaths(state, withUuid(uuid));
    return path ? at(state, path) : undefined;
};

export const clickDoesSomething = (card, manualMode) =>
    !!(manualMode || card?.selectable || card?.selected || card?.canPlay);

const selectionPrediction = (state, me, uuid) => {
    const toggle = me?.selectToggle;
    const card = toggle && findCard(state, uuid);
    if (!card || !(card.selectable || card.selected)) {
        return;
    }
    if (
        !card.selected &&
        toggle.limit !== undefined &&
        cardPaths(state, (one) => one.selected).length >= toggle.limit
    ) {
        return;
    }
    return { kind: 'select', uuid };
};

const pressFor = (state, me, uuid) => {
    const card = me && findCard(state, uuid);
    return card && clickDoesSomething(card, !!state.manualMode)
        ? { kind: 'press', uuid }
        : undefined;
};

const commands = ['menuButton'];

export const predictionFor = (message, args, state, user) => {
    const username = user?.username;
    const me = username && state?.players?.[username];

    if (message === 'cardClicked') {
        return [selectionPrediction(state, me, args[0]), pressFor(state, me, args[0])];
    }

    if (commands.includes(message)) {
        const [arg, uuid, method] = args;
        return me ? { kind: 'button', command: message, arg, uuid, method } : undefined;
    }

    if (message === 'chat') {
        const text = args[0];
        if (!username || typeof text !== 'string' || !text.trim() || text.startsWith('/')) {
            return;
        }
        if (!me && state?.muteSpectators) {
            return;
        }
        return {
            kind: 'chat',
            date: new Date().toISOString(),
            message: [{ name: username, argType: 'player' }, ' ', text]
        };
    }

    if (message === 'toggleOptionSetting' && me) {
        return { kind: 'setting', path: ['optionSettings', args[0]], value: !!args[1] };
    }
};

const renumber = (draft, card) => {
    const numbered = cardPaths(
        draft,
        (other) => other.uuid !== card.uuid && other.order !== undefined
    ).map((path) => at(draft, path));
    if (card.selected) {
        card.order = numbered.length + 1;
        return;
    }
    const removed = card.order;
    delete card.order;
    for (const other of numbered) {
        if (removed !== undefined && other.order > removed) {
            other.order -= 1;
        }
    }
};

const applyOne = (draft, prediction, username, base, settled) => {
    const me = username ? draft.players?.[username] : undefined;
    switch (prediction.kind) {
        case 'select':
            for (const path of cardPaths(base, withUuid(prediction.uuid))) {
                const card = at(draft, path);
                card.selected = !card.selected;
                if (me?.selectOrder) {
                    renumber(draft, card);
                } else if (!card.selected) {
                    delete card.order;
                }
            }
            break;
        case 'press':
            if (!settled) {
                for (const path of cardPaths(base, withUuid(prediction.uuid))) {
                    at(draft, path).pressed = true;
                }
            }
            break;
        case 'button': {
            if (settled) {
                break;
            }
            const button = me?.buttons?.find(
                (one) =>
                    one.uuid === prediction.uuid &&
                    (one.command || 'menuButton') === prediction.command &&
                    one.method === prediction.method &&
                    one.arg === prediction.arg
            );
            if (button) {
                button.pending = true;
            }
            break;
        }
        case 'chat':
            draft.messages?.push({
                date: prediction.date,
                message: prediction.message,
                ...(settled ? {} : { pending: true })
            });
            break;
        case 'setting': {
            const [key, option] = prediction.path;
            if (me?.[key] && option in me[key]) {
                me[key][option] = prediction.value;
            }
            break;
        }
    }
};

export const applyPredictions = (state, list, username, settled = false) => {
    if (!state || list.length === 0) {
        return state;
    }

    return createNextState(state, (draft) => {
        for (const prediction of list) {
            applyOne(draft, prediction, username, state, settled);
        }
    });
};
