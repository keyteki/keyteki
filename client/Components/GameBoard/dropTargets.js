const validTargets = {
    hand: ['play area', 'discard', 'deck', 'archives', 'purged'],
    'play area': ['discard', 'hand', 'deck', 'archives', 'purged'],
    discard: ['archives', 'hand', 'deck', 'play area', 'purged'],
    archives: ['hand', 'deck', 'play area', 'discard', 'purged'],
    deck: ['hand', 'discard', 'archives', 'play area', 'purged'],
    purged: ['deck', 'play area', 'discard', 'hand', 'archives']
};

const playTargets = ['play area', 'discard'];

export const canDrag = (card, source, manualMode) =>
    !!card &&
    (manualMode
        ? !!validTargets[source]
        : source === 'hand' && !!card.canPlay && !card.unselectable);

export const canDrop = ({ card, source, target, manualMode }) => {
    if (!card || !target || target === source) {
        return false;
    }

    if (manualMode) {
        return !!validTargets[source]?.includes(target);
    }

    return source === 'hand' && playTargets.includes(target) && !!card.canPlay;
};
