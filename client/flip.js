import { liftFrames, slapFor, slapFrames, slapsInto } from './tableFeel';

export const flipConfig = {
    duration: 380,
    exitDuration: 200,
    pileDuration: 600,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    shuffleGap: 600,
    sequenceDuration: 320,
    sequenceStep: 380,
    maxSequence: 2000,
    maxAnimated: 30,
    minDistance: 1
};

const rectOf = (el) => {
    const rect = el.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
};

const surfaceOf = (el) => el.querySelector('[data-card-surface]');

// Where an element sits at its own size, ignoring any turn or scale it is part way through
const untransformedRectOf = (el) => {
    const rect = el.getBoundingClientRect();
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    return {
        left: rect.left + (rect.width - width) / 2,
        top: rect.top + (rect.height - height) / 2,
        width,
        height
    };
};

const pileTargetOf = (el) => el.querySelector('[data-pile-target]') || el;

const measureCards = (root = document) => {
    const cards = new Map();
    root.querySelectorAll('[data-flip]').forEach((el) => {
        if (el.closest('[data-popup]')) {
            return;
        }
        const face = surfaceOf(el);
        cards.set(el.dataset.flip, {
            el,
            ...rectOf(el),
            face: face ? untransformedRectOf(face) : null,
            source: el.dataset.flipSource,
            owner: el.closest('[data-flip-owner]')?.dataset.flipOwner,
            parent: el.parentElement?.closest('[data-flip]')?.dataset.flip
        });
    });
    return cards;
};

const piles = new Map();

export const registerPile = (id, entry) => {
    piles.set(id, entry);
    return () => {
        if (piles.get(id) === entry) {
            piles.delete(id);
        }
    };
};

const placeOf = (entry) => ({
    ...rectOf(pileTargetOf(entry.el)),
    source: entry.source,
    owner: entry.owner
});

const livePiles = () => [...piles.values()].filter((entry) => entry.el?.isConnected);

const findPile = (uuid) => {
    const entry = livePiles().find((pile) => pile.uuids.has(uuid));
    return entry ? placeOf(entry) : null;
};

const findDeck = (owner) => {
    const entry = livePiles().find((pile) => pile.source === 'deck' && pile.owner === owner);
    return entry ? placeOf(entry) : null;
};

const measurePiles = () => {
    const places = new Map();
    for (const entry of livePiles()) {
        const place = placeOf(entry);
        entry.uuids.forEach((uuid) => places.set(uuid, place));
    }
    return places;
};

const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

// A card goes into or out of a pile at the height of the pile's counter, centred on it
const shrunkInto = (pile, card) => {
    const size = Math.min(1, pile.height / card.height);
    const middle = centre(pile);
    return {
        size,
        left: middle.x - (card.width * size) / 2,
        top: middle.y - (card.height * size) / 2
    };
};

export const planFlip = ({
    before,
    after,
    pilesBefore = new Map(),
    findPile: pileOf = () => null,
    findDeck: deckOf = () => null,
    config = flipConfig
}) => {
    if (!before || before.size === 0) {
        return [];
    }

    const plan = [];
    for (const [uuid, now] of after) {
        const was = before.get(uuid);
        if (was) {
            const dx = was.left - now.left;
            const dy = was.top - now.top;
            if (Math.abs(dx) < config.minDistance && Math.abs(dy) < config.minDistance) {
                continue;
            }
            plan.push({
                type: 'move',
                uuid,
                el: now.el,
                dx,
                dy,
                travel: !!was.carried || was.source !== now.source,
                old: { left: was.left, top: was.top },
                now: { left: now.left, top: now.top },
                fromSource: was.carried ? 'carried' : was.source,
                toSource: now.source
            });
            continue;
        }

        const origin = pilesBefore.get(uuid) || (now.source === 'hand' && deckOf(now.owner));
        if (!origin) {
            plan.push({
                type: 'fade',
                uuid,
                el: now.el,
                travel: true,
                now: { left: now.left, top: now.top },
                toSource: now.source
            });
            continue;
        }

        const start = shrunkInto(origin, now);
        plan.push({
            type: 'move',
            uuid,
            el: now.el,
            dx: start.left - now.left,
            dy: start.top - now.top,
            size: start.size,
            arrive: true,
            travel: true,
            sequential: true,
            old: { left: start.left, top: start.top },
            now: { left: now.left, top: now.top },
            fromSource: origin.source,
            toSource: now.source
        });
    }

    for (const [uuid, was] of before) {
        const gone = was.el ? !was.el.isConnected : !!was.faceNode;
        if (after.has(uuid) || !gone) {
            continue;
        }

        const pile = pileOf(uuid) || deckOf(was.owner);
        if (!pile) {
            if (was.el) {
                plan.push({
                    type: 'exit',
                    uuid,
                    el: was.el,
                    rect: was,
                    old: { left: was.left, top: was.top },
                    fromSource: was.source
                });
            }
            continue;
        }

        const end = shrunkInto(pile, was);
        plan.push({
            type: 'ghost',
            uuid,
            el: was.el,
            faceNode: was.el ? undefined : was.faceNode,
            rect: was,
            dx: end.left - was.left,
            dy: end.top - was.top,
            size: end.size,
            travel: true,
            old: { left: was.left, top: was.top },
            now: { left: end.left, top: end.top },
            fromSource: was.carried ? 'carried' : was.source,
            toSource: pile.source,
            returning: pile.source === 'deck'
        });
    }

    return relativeToParents(plan, after, config);
};

// An upgrade or a card underneath moves with the card it is on, so it only makes its own move on top
const relativeToParents = (plan, after, config) => {
    const leads = new Map(plan.filter((item) => item.uuid).map((item) => [item.uuid, item]));
    return plan.filter((item) => {
        const lead = leads.get(item.uuid && after.get(item.uuid)?.parent);
        if (!lead) {
            return true;
        }
        if (item.type !== 'move' || lead.type !== 'move' || lead.size || item.size) {
            return false;
        }

        item.dx -= lead.dx;
        item.dy -= lead.dy;
        return Math.abs(item.dx) >= config.minDistance || Math.abs(item.dy) >= config.minDistance;
    });
};

export const sequenceStep = (count, config = flipConfig) =>
    count > 1
        ? Math.min(config.sequenceStep, (config.maxSequence - config.duration) / (count - 1))
        : 0;

export const sequenceDelays = (count, config = flipConfig) => {
    const step = sequenceStep(count, config);
    return Array.from({ length: count }, (_, index) => index * step);
};

const sameRow = 20;
const byOldPlace = (a, b) => {
    if (!a.old || !b.old) {
        return 0;
    }

    const rows = a.old.top - b.old.top;
    return Math.abs(rows) > sameRow ? rows : a.old.left - b.old.left;
};

const dot = (a, b) => a.x * b.x + a.y * b.y;
const offset = (from, to) => ({ x: to.left - from.left, y: to.top - from.top });

// A card that shifts to make room (or close a gap) moves while the card that caused it travels
const causesShift = (traveller, shifter) => {
    const shift = offset(shifter.old, shifter.now);
    if (shifter.toSource == null) {
        return false;
    }
    if (
        traveller.fromSource === shifter.toSource &&
        dot(shift, offset(shifter.old, traveller.old)) > 0
    ) {
        return true;
    }

    return (
        traveller.toSource === shifter.toSource &&
        dot(shift, offset(traveller.now, shifter.now)) > 0
    );
};

export const holdAfterReturns = (plan, config = flipConfig) =>
    plan.filter((item) => item.returning).length > 1 ? config.duration + config.shuffleGap : 0;

export const scheduleFlip = (plan, config = flipConfig, held = new Map()) => {
    const hold = holdAfterReturns(plan, config);
    const travellers = plan
        .filter((item) => item.type !== 'exit' && item.travel && !item.returning)
        .sort(byOldPlace);
    const sequence = travellers.length > 1;
    const delays = sequenceDelays(travellers.length, config);
    const duration = sequence ? config.sequenceDuration : config.duration;

    const timedPlan = plan.map((item) => {
        if (item.type === 'exit') {
            return { ...item, delay: 0, duration: config.exitDuration };
        }
        if (item.returning) {
            return { ...item, delay: 0, duration: config.duration };
        }
        if (item.travel) {
            const wait = item.sequential ? hold : 0;
            return {
                ...item,
                delay: delays[travellers.indexOf(item)] + wait,
                // A card going into a discard or archives shrinks into it, which reads as too quick at a draw's pace
                duration: item.type === 'ghost' ? config.pileDuration : duration
            };
        }
        return { ...item, delay: 0, duration: config.duration };
    });
    const scheduled = timedPlan.map((item) => {
        const hold = item.uuid && held.get(item.uuid);
        return hold ? { ...item, delay: item.delay + hold.wait + dieTime, held: hold } : item;
    });

    return waitForLeaving(sequence ? sequenced(scheduled) : scheduled);
};

const waitForLeaving = (scheduled) => {
    const leavers = scheduled.filter((item) => item.held);
    if (leavers.length === 0) {
        return scheduled;
    }
    return scheduled.map((item) => {
        if (item.type !== 'move' || item.travel || item.held) {
            return item;
        }
        const causes = leavers.filter((leaver) => leaver.old && causesShift(leaver, item));
        if (causes.length === 0) {
            return item;
        }
        const delay = Math.max(item.delay, ...causes.map((leaver) => leaver.delay));
        const end = Math.max(item.delay + item.duration, delay + flipConfig.duration);
        return { ...item, delay, duration: end - delay };
    });
};

const sequenced = (scheduled) => {
    const timed = scheduled.filter((item) => item.type !== 'exit' && item.travel);
    return scheduled.map((item) => {
        if (item.type !== 'move' || item.travel) {
            return item;
        }

        const causes = timed.filter((traveller) => causesShift(traveller, item));
        if (causes.length === 0) {
            return item;
        }

        const start = Math.min(...causes.map((traveller) => traveller.delay));
        const end = Math.max(...causes.map((traveller) => traveller.delay + traveller.duration));
        return { ...item, delay: start, duration: end - start };
    });
};

export const keyframesFor = (item) => {
    if (item.type === 'fade') {
        return [
            { opacity: 0, transform: 'scale(0.9)' },
            { opacity: 1, transform: 'scale(1)' }
        ];
    }

    const origin = item.size ? { transformOrigin: '0 0' } : {};
    const size = (scale) => (item.size ? ` scale(${scale})` : '');
    const start = {
        ...origin,
        transform: `translate(${item.dx}px, ${item.dy}px)${size(item.size)}`
    };
    const end = { ...origin, transform: `translate(0, 0)${size(1)}` };

    if (item.arrive) {
        return [{ ...start, opacity: 0, offset: 0 }, { ...start, opacity: 1, offset: 0.15 }, end];
    }
    return [start, end];
};

const restingLevel = 200;
const landingPoint = 0.7;

export const landingFrames = (item, point = landingPoint) =>
    item.type === 'move' && item.travel
        ? [
              { zIndex: '205', offset: 0 },
              { zIndex: '205', offset: point, easing: 'steps(1, jump-start)' },
              { zIndex: String(restingLevel), offset: 1 }
          ]
        : null;

let pending = null;
let dropOrigin = null;
let holdUntil = 0;

export const holdFlip = (milliseconds) => {
    holdUntil = Math.max(holdUntil, performance.now() + milliseconds);
};

export const motionSettingOff = () => document.documentElement.dataset.motion === 'off';

export const motionOff = () =>
    document.hidden || performance.now() < holdUntil || motionSettingOff();

let drawHoldUntil = 0;

export const drawHoldRemaining = () => Math.max(0, drawHoldUntil - performance.now());

// A dropped card waits where it was let go, so the move the server makes flies from there
export const setDropOrigin = (origin) => {
    dropOrigin = origin;
};

export const capturedCard = (uuid) => pending?.cards.get(uuid);

const leaving = new Map();
const dieTime = 340;

export const holdLeaving = (uuid, { wait = 0, hide = 0 } = {}) => {
    leaving.set(uuid, { wait, hide });
};

// Timed from when the card's hold began, which a sequence of other moves may have put back
const dying = (el, { delay, held: { wait, hide } }, flight) => {
    const start = delay - wait - dieTime;
    const total = wait + dieTime + flight;
    const at = (time) => Math.min(1, time / total);
    if (hide > 0) {
        el.animate(
            [{ opacity: 0 }, { opacity: 0, offset: at(hide) }, { opacity: 1, offset: at(hide) }],
            { duration: total, delay: start, fill: 'backwards' }
        );
    }
    (surfaceOf(el) ?? el).animate(
        [
            { rotate: '0deg', translate: '0 0', filter: 'none' },
            { rotate: '0deg', translate: '0 0', filter: 'none', offset: at(wait) },
            {
                rotate: '0deg',
                translate: '0 0',
                filter: 'brightness(1.6) drop-shadow(0 0 14px #ef4444)',
                offset: at(wait + dieTime * 0.25)
            },
            {
                rotate: '-16deg',
                translate: '0 10px',
                filter: 'grayscale(0.7) brightness(0.7) drop-shadow(0 0 10px #ef4444)',
                offset: at(wait + dieTime)
            },
            { rotate: '0deg', translate: '0 0', filter: 'grayscale(0.3)' }
        ],
        { id: 'dying', duration: total, delay: start, easing: 'ease-out', composite: 'add' }
    );
};

export const captureCards = () => {
    if (motionOff()) {
        pending = null;
        return;
    }

    const cards = measureCards();
    if (dropOrigin) {
        const { uuid, rect, source, faceNode } = dropOrigin;
        const was = cards.get(uuid);
        cards.set(uuid, {
            ...was,
            el: null,
            ...rect,
            source,
            carried: true,
            faceNode
        });
    }
    pending = { cards, piles: measurePiles() };
};

let host = null;
const getHost = () => {
    if (!host?.isConnected) {
        host = document.createElement('div');
        host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1000';
        document.body.appendChild(host);
    }
    return host;
};

const detach = (el, rect) => {
    el.style.cssText += `;position:absolute;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;transform:none;visibility:visible`;
    getHost().appendChild(el);
};

const whenOver = (animation, done) => animation.finished.then(done, done);

// A copied canvas starts blank, and the card's own may still be drawing, so the copy follows it while it flies
const mirrorCanvases = (from, to) => {
    const sources = [...from.querySelectorAll('canvas')];
    const copies = [...to.querySelectorAll('canvas')];
    if (sources.length === 0) {
        return;
    }
    const draw = () => {
        if (!to.isConnected) {
            return;
        }
        copies.forEach((canvas, index) => {
            const source = sources[index];
            if (!source?.width || !source.height) {
                return;
            }
            canvas.width = source.width;
            canvas.height = source.height;
            canvas.getContext('2d')?.drawImage(source, 0, 0);
        });
        requestAnimationFrame(draw);
    };
    draw();
};

const playFit = () => {
    const play = document.querySelector('[data-region="play"]');
    return play ? getComputedStyle(play).getPropertyValue('--fit') : '';
};

export const fitOf = (el, { inPlay = false } = {}) => {
    if (el.isConnected) {
        return getComputedStyle(el).getPropertyValue('--fit');
    }
    return inPlay ? playFit() : '';
};

const copyOf = (el, options) => {
    const copy = el.cloneNode(true);
    // Cards take their size from the board area they are in, which a copy above the page is not
    const fit = fitOf(el, options);
    if (fit) {
        copy.style.setProperty('--fit', fit);
    }
    for (const node of [copy, ...copy.querySelectorAll('*')]) {
        node.removeAttribute('data-flip');
        node.style?.removeProperty('visibility');
    }
    return copy;
};

// A card that has left the board has its canvas cleared soon after, so one kept on screen longer is drawn from a copy
const snapshotOf = (el) => {
    const copy = copyOf(el, { inPlay: true });
    const sources = el.querySelectorAll('canvas');
    copy.querySelectorAll('canvas').forEach((canvas, index) => {
        const source = sources[index];
        if (!source?.width || !source.height) {
            return;
        }
        canvas.width = source.width;
        canvas.height = source.height;
        canvas.getContext('2d')?.drawImage(source, 0, 0);
    });
    return copy;
};

const endingAnimations = (el) =>
    el
        .getAnimations({ subtree: true })
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime));

const settledFlight = (el) =>
    Promise.allSettled(endingAnimations(el).map((animation) => animation.finished));

// The board's scrolling areas cut off anything outside them, so a card travelling into one flies as a copy above
// the page, and the card shows once the copy lands
const flyAbove = (el) => {
    if (!el.closest('[data-clips]')) {
        return { target: el, settle: () => null };
    }
    const copy = copyOf(el);
    detach(copy, rectOf(el));
    mirrorCanvases(el, copy);
    el.style.visibility = 'hidden';
    return {
        target: copy,
        settle: () => {
            const running = () =>
                endingAnimations(copy).filter((animation) => animation.playState !== 'finished');
            const done = () =>
                running().length > 0
                    ? Promise.allSettled(running().map((a) => a.finished)).then(done)
                    : Promise.resolve();
            return done().then(() => {
                copy.remove();
                el.style.visibility = '';
            });
        }
    };
};

const slapTotal = (toSource) => slapFor(toSource).move + slapFor(toSource).settle;
const slapShare = (toSource) => slapFor(toSource).move / slapTotal(toSource);

const animateSurface = (el, frames, options) => surfaceOf(el)?.animate(frames, options);

const liftCard = (el, { uuid, delay, duration, toSource, fromSource }) =>
    animateSurface(el, liftFrames({ uuid, toSource, fromSource }).card, {
        id: 'flip',
        duration,
        delay,
        easing: 'linear',
        fill: 'backwards'
    });

const bounceCard = (el, { uuid, delay, toSource, fromSource }) => {
    const frames = slapFrames({ uuid, toSource, fromSource });
    animateSurface(el, frames.card, {
        id: 'flip',
        duration: frames.total,
        delay,
        easing: 'linear',
        fill: 'backwards'
    });
};

const slapKeyframes = (item) => {
    const frames = keyframesFor(item);
    const end = frames[frames.length - 1];
    const lead = frames.slice(0, -1).map((frame) => ({ ...frame }));
    lead[0].offset = 0;
    lead[lead.length - 1].easing = slapFor(item.toSource).easing;

    return [...lead, { ...end, offset: slapShare(item.toSource) }, { ...end, offset: 1 }];
};

const builtGhost = (faceNode) => {
    const el = document.createElement('div');
    faceNode.style.margin = '0';
    el.append(faceNode);
    return el;
};

const animateGhost = (item) => {
    const { rect, dx, dy, delay, duration, size } = item;
    const el = item.el ?? builtGhost(item.faceNode);
    detach(el, rect);
    el.style.transformOrigin = '0 0';

    liftCard(el, item);
    const at = (scale) => `translate(${dx}px, ${dy}px) scale(${scale})`;
    // A card going onto a pile lands on it with a slap, then is the pile's top card
    const frames = slapsInto(item.toSource)
        ? [
              { transform: 'translate(0, 0) scale(1)', opacity: 1 },
              { transform: at(size), opacity: 1, offset: 0.6, easing: 'ease-out' },
              { transform: at(size * 1.06), opacity: 1, offset: 0.72, easing: 'ease-in' },
              { transform: at(size), opacity: 1, offset: 0.85 },
              { transform: at(size), opacity: 0 }
          ]
        : [
              { transform: 'translate(0, 0) scale(1)', opacity: 1 },
              { transform: at(size), opacity: 1, offset: 0.8 },
              { transform: at(size), opacity: 0 }
          ];
    const animation = el.animate(frames, {
        duration,
        delay,
        easing: flipConfig.easing,
        fill: 'both'
    });
    whenOver(animation, () => el.remove());
    return el;
};

const animateExit = ({ el, rect, duration, delay = 0 }) => {
    detach(el, rect);
    const animation = el.animate(
        [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(0.9)' }
        ],
        { duration, delay, easing: 'ease-in', fill: 'both' }
    );
    whenOver(animation, () => el.remove());
    return el;
};

const rise = [{ scale: 1 }, { scale: 1.08, offset: 0.5 }, { scale: 1 }];

export const pulseCard = (surface) => {
    if (!surface || motionOff()) {
        return;
    }

    surface.animate(rise, { id: 'pulse', duration: 380, easing: 'ease-in-out' });
};

// An exhausted card's box is turned sideways at once, so it starts turned back to how it was and turns into place
export const turnCard = (surface, exhausted) => {
    if (!surface || motionOff()) {
        return;
    }

    surface.animate([{ rotate: exhausted ? '-90deg' : '90deg' }, { rotate: '0deg' }], {
        id: 'turn',
        duration: 320,
        easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)'
    });
};

const flights = new Map();
const staleAfter = 3000;

const inFlight = () => {
    const now = performance.now();
    for (const [uuid, flight] of flights) {
        const stale = flight.copy && (!flight.copy.isConnected || now > flight.land + staleAfter);
        if (flight.end <= now || stale) {
            flights.delete(uuid);
        }
    }
    return new Set(flights.keys());
};

export const playPendingFlip = (root = document) => {
    const captured = pending;
    pending = null;
    dropOrigin = null;
    const held = new Map(leaving);
    leaving.clear();
    if (!captured || motionOff()) {
        return;
    }

    const flying = inFlight();
    root.querySelectorAll('[data-flip]').forEach((el) => {
        if (flying.has(el.dataset.flip)) {
            return;
        }
        el.getAnimations({ subtree: true })
            .filter((animation) => animation.id === 'flip')
            .forEach((animation) => animation.cancel());
    });

    const before = captured.cards;
    const after = measureCards(root);
    for (const uuid of flying) {
        before.delete(uuid);
        after.delete(uuid);
    }

    const plan = planFlip({
        before,
        after,
        pilesBefore: captured.piles,
        findPile,
        findDeck
    });
    if (plan.length === 0 || plan.length > flipConfig.maxAnimated) {
        return;
    }

    drawHoldUntil = Math.max(drawHoldUntil, performance.now() + holdAfterReturns(plan));
    for (const scheduled of scheduleFlip(plan, flipConfig, held)) {
        const item =
            scheduled.held && scheduled.el && scheduled.type !== 'move'
                ? { ...scheduled, el: snapshotOf(scheduled.el) }
                : scheduled;
        if (item.type === 'exit' || item.type === 'ghost') {
            const el = item.type === 'exit' ? animateExit(item) : animateGhost(item);
            if (item.held) {
                dying(el, item, item.duration * 0.3);
            }
            continue;
        }

        const flies = item.type === 'move' && item.travel;
        const slap = flies && slapsInto(item.toSource);
        const duration = slap ? slapTotal(item.toSource) : item.duration;
        const easing = slap ? 'linear' : flipConfig.easing;
        const { target, settle } = flies
            ? flyAbove(item.el)
            : { target: item.el, settle: () => null };
        target.animate(slap ? slapKeyframes(item) : keyframesFor(item), {
            id: 'flip',
            duration,
            easing,
            delay: item.delay,
            fill: 'backwards'
        });
        if (item.held) {
            dying(target, item, duration * 0.3);
        }

        if (flies) {
            const land = performance.now() + item.delay + duration;
            flights.set(item.uuid, {
                end: target === item.el ? land : Infinity,
                land,
                copy: target === item.el ? null : target
            });
            if (slap) {
                bounceCard(target, item);
            } else {
                liftCard(target, { ...item, duration });
            }
        }

        const landing = landingFrames(item, slap ? slapShare(item.toSource) * 0.85 : undefined);
        if (landing && target === item.el) {
            target.animate(landing, {
                id: 'flip',
                duration,
                easing,
                delay: item.delay,
                fill: 'backwards'
            });
        }
        const landed = () => {
            if (target !== item.el && flights.get(item.uuid)?.copy === target) {
                flights.delete(item.uuid);
            }
        };
        (settle() ?? settledFlight(target)).then(landed, landed);
    }
};
