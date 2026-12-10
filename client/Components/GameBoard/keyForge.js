import { motionOff } from '../../flip';
import { barOf } from './amberFlight';
import { KeyImages } from './Keys';

const duration = 1500;
const between = 450;
const noAmberWait = 150;
const landsAt = 0.78;

const forgedColours = (player) =>
    Object.entries(player?.stats?.keys ?? {})
        .filter(([, forged]) => forged)
        .map(([colour]) => colour);

const boardArea = () => {
    const halves = [...document.querySelectorAll('.board-play')]
        .map((half) => half.getBoundingClientRect())
        .filter((rect) => rect.width > 0);
    if (halves.length === 0) {
        return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    }
    const left = Math.min(...halves.map((rect) => rect.left));
    const top = Math.min(...halves.map((rect) => rect.top));
    const right = Math.max(...halves.map((rect) => rect.right));
    const bottom = Math.max(...halves.map((rect) => rect.bottom));
    return { left, top, width: right - left, height: bottom - top };
};

const place = (element, rect) =>
    Object.assign(element.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`
    });

const ring = (rect, delay) => {
    const burst = document.createElement('div');
    burst.className = 'key-forge-ring';
    const size = Math.max(rect.width, rect.height) * 1.4;
    place(burst, {
        left: rect.left + rect.width / 2 - size / 2,
        top: rect.top + rect.height / 2 - size / 2,
        width: size,
        height: size
    });
    document.body.append(burst);
    const animation = burst.animate(
        [
            { transform: 'scale(0.3)', opacity: 0.9 },
            { transform: 'scale(2.6)', opacity: 0 }
        ],
        { duration: 500, delay, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }
    );
    animation.onfinish = animation.oncancel = () => burst.remove();
};

const forgeOne = (image, colour, bar, delay) => {
    const rect = image.getBoundingClientRect();
    if (rect.width === 0) {
        return;
    }

    const area = boardArea();
    const scale = Math.max(2, Math.min(area.height * 0.4, 220) / rect.height);
    const width = rect.width * scale;
    const height = rect.height * scale;
    const centreX = area.left + area.width / 2;
    const centreY = area.top + area.height / 2;
    const dx = rect.left + rect.width / 2 - centreX;
    const dy = rect.top + rect.height / 2 - centreY;

    // Drawn at its largest and scaled down, so it stays sharp when it grows
    const key = document.createElement('div');
    key.className = 'key-forge';
    place(key, { left: centreX - width / 2, top: centreY - height / 2, width, height });
    const faces = document.createElement('div');
    faces.className = 'key-forge-faces';
    for (const src of [KeyImages[colour].unforged, KeyImages[colour].forged]) {
        const face = document.createElement('img');
        face.src = src;
        face.alt = '';
        faces.append(face);
    }
    key.append(faces);
    document.body.append(key);
    image.style.visibility = 'hidden';

    const home = `translate(${dx}px, ${dy}px) scale(${1 / scale})`;
    const timing = { duration, delay, fill: 'backwards' };

    const flight = key.animate(
        [
            { transform: home, filter: 'drop-shadow(0 0 0 transparent)' },
            {
                transform: 'translate(0, 0) scale(1) rotate(-6deg)',
                filter: 'drop-shadow(0 0 16px var(--color-gold))',
                offset: 0.26,
                easing: 'ease-in-out'
            },
            {
                transform: 'translate(0, 0) scale(1) rotate(0deg)',
                filter: 'drop-shadow(0 0 28px var(--color-gold))',
                offset: 0.6,
                easing: 'cubic-bezier(0.55, 0, 0.9, 0.4)'
            },
            {
                transform: `${home} scale(1.35, 0.7)`,
                filter: 'drop-shadow(0 0 8px var(--color-gold))',
                offset: landsAt
            },
            { transform: `${home} scale(0.9, 1.12)`, offset: 0.86 },
            { transform: `${home} scale(1.05, 0.96)`, offset: 0.93 },
            { transform: home, filter: 'drop-shadow(0 0 0 transparent)' }
        ],
        timing
    );
    faces.animate(
        [
            { transform: 'rotateY(0deg)' },
            { transform: 'rotateY(0deg)', offset: 0.24, easing: 'ease-in-out' },
            { transform: 'rotateY(180deg)', offset: 0.56 },
            { transform: 'rotateY(180deg)' }
        ],
        timing
    );

    const impact = delay + duration * landsAt;
    ring(rect, impact);
    bar?.animate(
        [
            { translate: '0 0' },
            { translate: '0 3px', offset: 0.25 },
            { translate: '0 -2px', offset: 0.55 },
            { translate: '0 1px', offset: 0.8 },
            { translate: '0 0' }
        ],
        { duration: 260, delay: impact }
    );

    flight.onfinish = flight.oncancel = () => {
        key.remove();
        image.style.visibility = '';
    };
};

// A newly forged key rises, turns over to its forged side and slams back into place, once the Æmber spent
// on it has landed
export const playForges = (before, after, landsOnKeys = {}) => {
    if (motionOff()) {
        return;
    }
    for (const [name, player] of Object.entries(after ?? {})) {
        if (!before?.[name]) {
            continue;
        }
        const had = forgedColours(before[name]);
        const fresh = forgedColours(player).filter((colour) => !had.includes(colour));
        const bar = barOf(name);
        fresh.forEach((colour, index) => {
            const image = bar?.querySelector(`[data-keys] [data-key="${colour}"]`);
            if (image) {
                forgeOne(image, colour, bar, (landsOnKeys[name] ?? noAmberWait) + between * index);
            }
        });
    }
};
