const validTargets = {
    hand: ['play area', 'discard', 'deck', 'archives', 'purged'],
    'play area': ['discard', 'hand', 'deck', 'archives', 'purged'],
    discard: ['archives', 'hand', 'deck', 'play area', 'purged'],
    archives: ['hand', 'deck', 'play area', 'discard', 'purged'],
    deck: ['hand', 'discard', 'archives', 'play area', 'purged'],
    purged: ['deck', 'play area', 'discard', 'hand', 'archives']
};

const playTargets = ['play area', 'discard'];

export const slipDistance = 20;

export const canUse = (card, use, at) => {
    const uses = card?.uses;
    switch (use) {
        case 'reap':
            return !!(uses?.reap || uses?.unstun);
        case 'action':
            return !!uses?.action;
        case 'fight':
            return !!uses?.fight?.includes(at);
        case undefined:
            return !!(uses?.reap || uses?.unstun || uses?.action || uses?.fight?.length);
        default:
            return false;
    }
};

export const canDrag = (card, source, manualMode) =>
    !!card &&
    (manualMode
        ? !!validTargets[source]
        : (source === 'hand' && !!card.canPlay && !card.unselectable) ||
          (source === 'play area' && canUse(card)));

export const canDrop = ({ card, source, target, at, manualMode }) => {
    if (!card || !target || target === source) {
        return false;
    }

    if (manualMode) {
        return !!validTargets[source]?.includes(target);
    }

    if (source === 'play area') {
        return canUse(card, target, at);
    }

    return source === 'hand' && playTargets.includes(target) && !!card.canPlay;
};
