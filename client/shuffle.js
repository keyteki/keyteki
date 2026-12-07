import { drawHoldRemaining, flipConfig, motionOff } from './flip';

export const shuffleConfig = { duration: 800, grow: 1.12, shake: 3 };

export const deckFrames = (config = shuffleConfig) => {
    const at = (offset, x, rotate, scale = config.grow) => ({
        offset,
        transform: `translateX(${x}px) rotate(${rotate}deg) scale(${scale})`
    });

    return [
        at(0, 0, 0, 1),
        at(0.15, 0, 0),
        at(0.3, -config.shake, -3),
        at(0.45, config.shake, 3),
        at(0.6, -config.shake * 0.6, -2),
        at(0.78, 0, 0),
        at(1, 0, 0, 1)
    ];
};

const playShuffle = (deck, delay = 0) => {
    if (!deck?.offsetWidth || motionOff()) {
        return;
    }

    deck.animate(deckFrames(), {
        duration: shuffleConfig.duration,
        delay,
        easing: 'ease-in-out'
    });
};

const seen = new Map();

export const forgetShuffles = () => seen.clear();

export const playShuffles = (players) => {
    for (const player of Object.values(players ?? {})) {
        if (player.deckShuffles === undefined) {
            continue;
        }

        const before = seen.get(player.name);
        seen.set(player.name, player.deckShuffles);
        if (before === undefined || player.deckShuffles <= before) {
            continue;
        }

        const hold = drawHoldRemaining();
        playShuffle(
            document.querySelector(`[data-flip-deck="${CSS.escape(player.name)}"]`),
            hold > 0 ? Math.max(0, hold - flipConfig.shuffleGap) : 0
        );
    }
};
