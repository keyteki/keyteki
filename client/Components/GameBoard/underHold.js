export const underHoldConfig = { delay: 500, tolerance: 6 };

const inPlay = '[data-flip][data-flip-source="play area"]';

// The card a point is over, not an upgrade on it, so a card under it goes under the creature or artifact
export const cardInPlayAt = ({ x, y }, carriedUuid, root = document) => {
    let card = root.elementFromPoint(x, y)?.closest(inPlay);
    while (card?.parentElement?.closest(inPlay)) {
        card = card.parentElement.closest(inPlay);
    }
    if (!card || card.dataset.flip === carriedUuid) {
        return null;
    }
    const alreadyUnder = card.querySelector(`.underneath [data-flip="${CSS.escape(carriedUuid)}"]`);
    return alreadyUnder ? null : card.dataset.flip;
};

export const createUnderHold = ({ onArm, config = underHoldConfig }) => {
    let held = { uuid: null, x: 0, y: 0 };
    let timer = null;

    const reset = () => {
        clearTimeout(timer);
        timer = null;
        held = { uuid: null, x: 0, y: 0 };
        onArm(null);
    };

    const track = (point, uuid) => {
        const moved = Math.hypot(point.x - held.x, point.y - held.y) > config.tolerance;
        if (uuid === held.uuid && !moved) {
            return;
        }
        clearTimeout(timer);
        onArm(null);
        held = { uuid, x: point.x, y: point.y };
        timer = uuid ? setTimeout(() => onArm(uuid), config.delay) : null;
    };

    return { track, reset };
};

export const markUnderTarget = (uuid) => {
    document
        .querySelectorAll('[data-under-target]')
        .forEach((card) => card.removeAttribute('data-under-target'));
    if (uuid) {
        document
            .querySelector(`${inPlay}[data-flip="${CSS.escape(uuid)}"]`)
            ?.setAttribute('data-under-target', '');
    }
};
