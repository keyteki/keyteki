import DamageImage from '../../assets/img/damage.png';
import { capturedCard, fitOf, holdLeaving, motionOff } from '../../flip';

const travel = 360;
const fade = 180;
const impact = 650;
const size = 40;

const damageOf = (players, uuid) => {
    for (const player of Object.values(players ?? {})) {
        const card = (player.cardPiles?.cardsInPlay ?? []).find((one) => one.uuid === uuid);
        if (card) {
            return { inPlay: true, damage: card.tokens?.damage ?? 0 };
        }
    }
    return { inPlay: false, damage: 0 };
};

const cardEl = (uuid) => document.querySelector(`[data-flip="${CSS.escape(uuid)}"]`);

// A creature destroyed in the fight has gone from the board, so it is found where it was before
const rectOf = (uuid) => cardEl(uuid)?.getBoundingClientRect() ?? capturedCard(uuid) ?? null;

const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

const place = (el, point, width, height = width) =>
    Object.assign(el.style, {
        left: `${point.x - width / 2}px`,
        top: `${point.y - height / 2}px`,
        width: `${width}px`,
        height: `${height}px`
    });

const finish = (animation, el) => {
    animation.onfinish = animation.oncancel = () => el.remove();
};

const strike = (from, to) => {
    const token = document.createElement('img');
    token.src = DamageImage;
    token.alt = '';
    token.className = 'fight-token';
    place(token, from, size);
    document.body.append(token);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    // Bowed to one side, so two tokens crossing in a fight pass each other rather than collide
    const bow = Math.min(60, Math.hypot(dx, dy) * 0.15);
    const nx = (-dy / (Math.hypot(dx, dy) || 1)) * bow;
    const ny = (dx / (Math.hypot(dx, dy) || 1)) * bow;
    finish(
        token.animate(
            [
                { transform: 'translate(0, 0) scale(0.7) rotate(0deg)', opacity: 1 },
                {
                    transform: `translate(${dx * 0.5 + nx}px, ${
                        dy * 0.5 + ny
                    }px) scale(1.2) rotate(180deg)`,
                    opacity: 1,
                    offset: 0.5
                },
                {
                    transform: `translate(${dx}px, ${dy}px) scale(1) rotate(360deg)`,
                    opacity: 1,
                    offset: travel / (travel + fade),
                    easing: 'ease-out'
                },
                { transform: `translate(${dx}px, ${dy}px) scale(1.6) rotate(360deg)`, opacity: 0 }
            ],
            { duration: travel + fade, easing: 'ease-in', fill: 'backwards' }
        ),
        token
    );
};

const lungeTime = 620;
const contactAt = 0.42;
const reach = 0.35;

const surfaceOf = (uuid) => cardEl(uuid)?.querySelector('[data-card-surface]') ?? null;

const copySurface = (surface) => {
    const copy = surface.cloneNode(true);
    // A cloned canvas starts blank, and in-play cards are drawn on one
    const canvases = surface.querySelectorAll('canvas');
    copy.querySelectorAll('canvas').forEach((canvas, index) => {
        const source = canvases[index];
        if (source?.width && source.height) {
            canvas.getContext('2d')?.drawImage(source, 0, 0);
        }
    });
    copy.style.margin = '0';
    copy.style.visibility = 'visible';
    return copy;
};

// The attacker is drawn above the board, as a crowded row clips whatever leaves it
const lunge = (uuid, contact) => {
    const live = surfaceOf(uuid);
    // One destroyed in the fight has left the board, and lunges as it was before
    const was = capturedCard(uuid);
    const surface = live ?? was?.el?.querySelector('[data-card-surface]');
    const face = live ? live.getBoundingClientRect() : was?.face;
    if (!surface || !face) {
        return false;
    }
    const home = centre(face);
    const turning = live ? live.getAnimations().filter((animation) => animation.id === 'turn') : [];
    turning.forEach((animation) => animation.cancel());
    const startAngle = turning.length > 0 ? '-90deg' : '0deg';

    const width = live ? live.offsetWidth : face.width;
    const height = live ? live.offsetHeight : face.height;
    const host = document.createElement('div');
    host.className = 'fight-lunge';
    const fit = fitOf(surface, { inPlay: true });
    if (fit) {
        host.style.setProperty('--fit', fit);
    }
    place(host, home, width, height);
    host.append(copySurface(surface));
    document.body.append(host);
    if (live) {
        live.style.visibility = 'hidden';
    }

    const start = live && was ? centre(was) : home;
    const at = (point) => `${point.x - home.x}px ${point.y - home.y}px`;
    const pulled = {
        x: contact.x - (contact.x - start.x) * 0.06,
        y: contact.y - (contact.y - start.y) * 0.06
    };
    // translate and scale rather than transform, which would be turned along with the card
    const animation = host.animate(
        [
            {
                translate: at(start),
                rotate: startAngle,
                easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)'
            },
            {
                translate: at(contact),
                scale: '1.08',
                rotate: startAngle,
                offset: contactAt,
                easing: 'ease-out'
            },
            { translate: at(pulled), scale: '0.97', rotate: startAngle, offset: contactAt + 0.1 },
            {
                translate: at(start),
                scale: '1',
                rotate: startAngle,
                offset: 0.8,
                easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)'
            },
            { translate: '0px 0px', scale: '1', rotate: '0deg' }
        ],
        { duration: lungeTime, easing: 'ease-in-out' }
    );
    animation.onfinish = animation.oncancel = () => {
        host.remove();
        if (live) {
            live.style.visibility = '';
        }
    };
    return true;
};

const knock = (uuid, toward, delay) => {
    const distance = Math.hypot(toward.x, toward.y) || 1;
    const push = { x: (toward.x / distance) * 16, y: (toward.y / distance) * 16 };
    const tilt = toward.x >= 0 ? 4 : -4;
    surfaceOf(uuid)?.animate(
        [
            { translate: '0 0', rotate: '0deg' },
            { translate: `${push.x}px ${push.y}px`, rotate: `${tilt}deg`, offset: 0.25 },
            { translate: `${-push.x * 0.2}px ${-push.y * 0.2}px`, rotate: '0deg', offset: 0.65 },
            { translate: '0 0', rotate: '0deg' }
        ],
        { id: 'fight-knock', duration: 380, delay, easing: 'ease-out', composite: 'add' }
    );
};

const ring = (at, delay) => {
    const el = document.createElement('div');
    el.className = 'fight-impact';
    place(el, at, 70);
    document.body.append(el);
    finish(
        el.animate(
            [
                { transform: 'scale(0.3)', opacity: 0.9 },
                { transform: 'scale(1.6)', opacity: 0 }
            ],
            { duration: impact * 0.6, delay, easing: 'ease-out', fill: 'backwards' }
        ),
        el
    );
};

const damageNumber = (at, dealt, delay) => {
    if (dealt <= 0) {
        return;
    }
    const number = document.createElement('div');
    number.className = 'fight-damage';
    number.textContent = `−${dealt}`;
    place(number, at, 80, 40);
    document.body.append(number);
    finish(
        number.animate(
            [
                { transform: 'translateY(0) scale(0.6)', opacity: 0 },
                { transform: 'translateY(-10px) scale(1.25)', opacity: 1, offset: 0.2 },
                { transform: 'translateY(-44px) scale(1)', opacity: 0 }
            ],
            { duration: impact * 1.4, delay, easing: 'ease-out', fill: 'backwards' }
        ),
        number
    );
};

const hit = (uuid, at, dealt) => {
    const ring = document.createElement('div');
    ring.className = 'fight-impact';
    place(ring, at, 70);
    document.body.append(ring);
    finish(
        ring.animate(
            [
                { transform: 'scale(0.3)', opacity: 0.9 },
                { transform: 'scale(1.6)', opacity: 0 }
            ],
            { duration: impact * 0.6, delay: travel, easing: 'ease-out', fill: 'backwards' }
        ),
        ring
    );

    if (dealt > 0) {
        const number = document.createElement('div');
        number.className = 'fight-damage';
        number.textContent = `−${dealt}`;
        place(number, at, 80, 40);
        document.body.append(number);
        finish(
            number.animate(
                [
                    { transform: 'translateY(0) scale(0.6)', opacity: 0 },
                    { transform: 'translateY(-10px) scale(1.25)', opacity: 1, offset: 0.2 },
                    { transform: 'translateY(-44px) scale(1)', opacity: 0 }
                ],
                { duration: impact * 1.4, delay: travel, easing: 'ease-out', fill: 'backwards' }
            ),
            number
        );
    }

    const surface = cardEl(uuid)?.querySelector('[data-card-surface]');
    surface?.animate(
        [
            { translate: '0 0' },
            { translate: '-5px 0', offset: 0.2 },
            { translate: '5px 0', offset: 0.45 },
            { translate: '-3px 0', offset: 0.7 },
            { translate: '0 0' }
        ],
        { id: 'fight-shake', duration: 300, delay: travel, easing: 'ease-out' }
    );
};

let shown = null;

export const playFights = (before, after, fights) => {
    const latest = fights?.at(-1)?.id ?? 0;
    // The fights already over when the board opened are not replayed
    if (shown === null || latest < shown) {
        shown = latest;
        return;
    }
    const fresh = (fights ?? []).filter((fight) => fight.id > shown);
    shown = latest;
    if (motionOff()) {
        return;
    }

    for (const fight of fresh) {
        const from = rectOf(fight.attacker);
        const to = rectOf(fight.defender);
        if (!from || !to) {
            continue;
        }
        const a = centre(from);
        const d = centre(to);
        const dealtTo = (uuid) => {
            const was = damageOf(before, uuid);
            const now = damageOf(after, uuid);
            return { dealt: now.inPlay ? now.damage - was.damage : 0, destroyed: !now.inPlay };
        };
        const struck = dealtTo(fight.defender);
        const back = dealtTo(fight.attacker);

        // A creature dragged onto its target is let go there, and hits from where it was dropped
        const dropped = capturedCard(fight.attacker)?.carried;
        const start = dropped ? centre(capturedCard(fight.attacker)) : a;
        const dx = d.x - start.x;
        const dy = d.y - start.y;
        const contact = {
            x: start.x + dx * (1 - reach),
            y: start.y + dy * (1 - reach)
        };
        const meet = { x: start.x + dx * (1 - reach / 2), y: start.y + dy * (1 - reach / 2) };

        if (!dropped && !lunge(fight.attacker, contact)) {
            strike(a, d);
            hit(fight.defender, d, struck.dealt);
            if (back.dealt > 0 || back.destroyed) {
                strike(d, a);
                hit(fight.attacker, a, back.dealt);
            }
            continue;
        }

        const delay = dropped ? 0 : lungeTime * contactAt;
        if (struck.destroyed) {
            holdLeaving(fight.defender, { wait: delay });
        }
        if (back.destroyed) {
            holdLeaving(fight.attacker, dropped ? {} : { wait: lungeTime, hide: lungeTime });
        }
        ring(meet, delay);
        if (!struck.destroyed) {
            knock(fight.defender, { x: dx, y: dy }, delay);
        }
        damageNumber(d, struck.dealt, delay);
        damageNumber(a, back.dealt, delay + 120);
    }
};

export const forgetFights = () => {
    shown = null;
};
