import DamageImage from '../../assets/img/damage.png';
import { capturedCard, motionOff } from '../../flip';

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
        strike(a, d);
        hit(fight.defender, d, dealtTo(fight.defender).dealt);
        const back = dealtTo(fight.attacker);
        if (back.dealt > 0 || back.destroyed) {
            strike(d, a);
            hit(fight.attacker, a, back.dealt);
        }
    }
};

export const forgetFights = () => {
    shown = null;
};
