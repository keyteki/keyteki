import AmberImage from '../../assets/img/amber.png';
import { capturedCard, motionOff } from '../../flip';

const maxShown = 8;
const stagger = 70;
const duration = 650;
const afterCards = 300;

const amberOf = (player) => player?.stats?.amber ?? 0;
const forgedOf = (player) => Object.values(player?.stats?.keys ?? {}).filter(Boolean).length;
const inPlay = (player) => player?.cardPiles?.cardsInPlay ?? [];
const tokensOf = (card) => card?.tokens?.amber ?? 0;

const cardsByUuid = (players) => {
    const found = new Map();
    for (const [name, player] of Object.entries(players ?? {})) {
        for (const card of inPlay(player)) {
            found.set(card.uuid, { card, owner: name });
        }
    }
    return found;
};

// Where each Æmber that changed hands came from and went to, worked out from two game states
export const planAmber = (before, after) => {
    const names = Object.keys(after ?? {}).filter((name) => before?.[name]);
    if (names.length === 0) {
        return [];
    }
    const flights = [];
    const fly = (from, to, count) => count > 0 && flights.push({ from, to, count });
    const change = Object.fromEntries(
        names.map((name) => [name, amberOf(after[name]) - amberOf(before[name])])
    );

    for (const name of names) {
        const forged = forgedOf(after[name]) - forgedOf(before[name]);
        if (forged > 0 && change[name] < 0) {
            const spent = Math.min(-change[name], (after[name].stats?.keyCost ?? 6) * forged);
            fly({ pool: name }, { keys: name }, spent);
            change[name] += spent;
        }
    }

    for (const loser of names) {
        for (const winner of names) {
            if (loser !== winner && change[loser] < 0 && change[winner] > 0) {
                const count = Math.min(-change[loser], change[winner]);
                fly({ pool: loser }, { pool: winner }, count);
                change[loser] += count;
                change[winner] -= count;
            }
        }
    }

    const was = cardsByUuid(before);
    const now = cardsByUuid(after);
    const tokenChange = new Map();
    for (const uuid of new Set([...was.keys(), ...now.keys()])) {
        const delta = tokensOf(now.get(uuid)?.card) - tokensOf(was.get(uuid)?.card);
        if (delta !== 0) {
            tokenChange.set(uuid, delta);
        }
    }

    for (const uuid of tokenChange.keys()) {
        for (const name of names) {
            const left = tokenChange.get(uuid);
            if (left > 0 && change[name] < 0) {
                const count = Math.min(left, -change[name]);
                fly({ pool: name }, { card: uuid }, count);
                change[name] += count;
                tokenChange.set(uuid, tokenChange.get(uuid) - count);
            } else if (left < 0 && change[name] > 0) {
                const count = Math.min(-left, change[name]);
                fly({ card: uuid }, { pool: name }, count);
                change[name] -= count;
                tokenChange.set(uuid, tokenChange.get(uuid) + count);
            }
        }
    }

    for (const name of names) {
        const reapers = inPlay(after[name]).filter(
            (card) => card.exhausted && was.get(card.uuid) && !was.get(card.uuid).card.exhausted
        );
        for (const card of reapers) {
            if (change[name] > 0) {
                fly({ card: card.uuid }, { pool: name }, 1);
                change[name] -= 1;
            }
        }
        if (change[name] > 0) {
            const seen = new Set([
                ...inPlay(before[name]).map((card) => card.uuid),
                ...(before[name].cardPiles?.discard ?? []).map((card) => card.uuid)
            ]);
            const played = [...inPlay(after[name]), ...(after[name].cardPiles?.discard ?? [])]
                .filter((card) => !seen.has(card.uuid))
                .pop();
            if (played) {
                fly({ card: played.uuid }, { pool: name }, change[name]);
                change[name] = 0;
            }
        }
    }

    return flights;
};

export const barOf = (name) =>
    document.querySelector(`.player-stats[data-flip-owner="${CSS.escape(name)}"]`);

const rectOf = (place) => {
    let el = null;
    if (place.pool) {
        el = barOf(place.pool)?.querySelector('.stat-image.amber');
    } else if (place.keys) {
        el = barOf(place.keys)?.querySelector('[data-keys]');
    } else if (place.card) {
        el = document.querySelector(`[data-flip="${CSS.escape(place.card)}"]`);
        if (!el) {
            return capturedCard(place.card) ?? null;
        }
    }
    return el?.getBoundingClientRect() ?? null;
};

const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

const flyOne = (from, to, delay) => {
    const size = 26;
    const icon = document.createElement('img');
    icon.src = AmberImage;
    icon.alt = '';
    icon.className = 'amber-flight';
    Object.assign(icon.style, {
        left: `${from.x - size / 2}px`,
        top: `${from.y - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`
    });
    document.body.append(icon);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lift = -Math.min(120, 40 + Math.hypot(dx, dy) * 0.2);
    const animation = icon.animate(
        [
            { transform: 'translate(0, 0) scale(0.4)', opacity: 0 },
            {
                transform: `translate(${dx * 0.15}px, ${dy * 0.15 + lift * 0.6}px) scale(1.15)`,
                opacity: 1,
                offset: 0.2
            },
            {
                transform: `translate(${dx * 0.6}px, ${dy * 0.6 + lift}px) scale(1)`,
                opacity: 1,
                offset: 0.6
            },
            { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, opacity: 0.9 }
        ],
        { duration, delay, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'backwards' }
    );
    animation.onfinish = animation.oncancel = () => icon.remove();
};

// Returns, for each player whose keys Æmber flew to, how long until the last of it lands
export const playAmber = (before, after) => {
    const landsOnKeys = {};
    if (motionOff()) {
        return landsOnKeys;
    }
    let delay = afterCards;
    for (const flight of planAmber(before, after)) {
        const from = rectOf(flight.from);
        const to = rectOf(flight.to);
        if (!from || !to) {
            continue;
        }
        const shown = Math.min(flight.count, maxShown);
        for (let index = 0; index < shown; index++) {
            flyOne(centre(from), centre(to), delay + index * stagger);
        }
        if (flight.to.keys) {
            landsOnKeys[flight.to.keys] = delay + (shown - 1) * stagger + duration;
        }
        delay += shown * stagger;
    }
    return landsOnKeys;
};
