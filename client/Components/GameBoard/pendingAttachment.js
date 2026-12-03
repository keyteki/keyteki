export const findPendingAttachment = (cards) => cards?.find((card) => card.beingAttached);

export const withoutPendingAttachment = (cards) =>
    cards?.some((card) => card.beingAttached) ? cards.filter((card) => !card.beingAttached) : cards;
