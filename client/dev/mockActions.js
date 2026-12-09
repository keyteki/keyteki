import boardFixtures from './boardFixtures.json';

export const viewer = 'test0';
export const spectatorName = 'Watcher';

const cardFields = ['uuid', 'location', 'tokens', 'exhausted', 'upgrades', 'childCards', 'new'];
const templates = new Map();
const collect = (value) => {
    if (Array.isArray(value)) {
        value.forEach(collect);
    } else if (value && typeof value === 'object') {
        if (typeof value.id === 'string' && value.uuid && value.name && !templates.has(value.id)) {
            const template = { ...value };
            cardFields.forEach((field) => delete template[field]);
            templates.set(value.id, template);
        }
        Object.values(value).forEach(collect);
    }
};
Object.values(boardFixtures).forEach((fixture) => collect(fixture.game.players));

export const allCards = Object.assign({}, ...Object.values(boardFixtures).map((f) => f.cards));

export const makeCard = (id, location, uuid = crypto.randomUUID()) => ({
    ...structuredClone(templates.get(id)),
    uuid,
    location,
    tokens: {},
    exhausted: false,
    upgrades: [],
    childCards: [],
    selectable: false,
    unselectable: false
});

const templateOf = (type, houses = []) => {
    const all = [...templates.values()].filter((card) => card.type === type);
    return (all.find((card) => houses.includes(card.printedHouse)) ?? all[0])?.id;
};

const opponentOf = (game, name) => Object.keys(game.players).find((other) => other !== name);
const piles = (game, name) => game.players[name].cardPiles;
const pileNames = { 'play area': 'cardsInPlay' };
const pileOf = (game, name, source) => {
    const key = pileNames[source] ?? source;
    const cardPiles = piles(game, name);
    if (!cardPiles[key]) {
        cardPiles[key] = [];
    }
    return cardPiles[key];
};
const facedown = (uuid, controller) => ({
    controller,
    location: 'hand',
    facedown: true,
    uuid,
    tokens: {},
    selectable: false,
    unselectable: false,
    pseudoDamage: 0,
    wardBroken: false
});

const cardArg = (card) => ({
    argType: 'card',
    id: card.id,
    image: card.image,
    label: card.name,
    name: card.name,
    facedown: false,
    type: card.type,
    locale: card.locale
});
const logArg = (part) => {
    if (part?.uuid) {
        return cardArg(part);
    }
    return part?.player ? { name: part.player, argType: 'nonAvatarPlayer' } : part;
};
const addMessage = (game, message, extra = {}) => {
    game.messages = [
        ...(game.messages ?? []),
        {
            id: crypto.randomUUID(),
            date: new Date().toISOString(),
            message,
            activePlayer: Object.keys(game.players).find((name) => game.players[name].activePlayer),
            ...extra
        }
    ];
};
const log = (game, ...parts) => addMessage(game, parts.map(logArg));
const chat = (game, name, text) =>
    addMessage(game, [{ name, argType: 'player' }, ` ${text}`], { type: 'chat' });
const who = (name) => ({ player: name });

const take = (game, name, source, pick = () => true) => {
    const pile = pileOf(game, name, source);
    const index = pile.findIndex(pick);
    return index < 0 ? null : pile.splice(index, 1)[0];
};

const fromDeck = (game, name) => {
    const player = game.players[name];
    if (name === viewer) {
        const card =
            take(game, name, 'deck') ?? makeCard(templateOf('creature', player.houses), 'deck');
        player.numDeckCards = Math.max(0, (player.numDeckCards ?? 1) - 1);
        return card;
    }
    player.numDeckCards = Math.max(0, (player.numDeckCards ?? 1) - 1);
    return facedown(crypto.randomUUID(), name);
};

const toHand = (game, name, card) => {
    pileOf(game, name, 'hand').push(
        name === viewer && !card.facedown
            ? { ...card, location: 'hand' }
            : facedown(card.uuid, name)
    );
};

const fromHand = (game, name, type) => {
    const player = game.players[name];
    const card = take(game, name, 'hand', (one) => one.facedown || !type || one.type === type);
    const id = templateOf(type ?? 'creature', player.houses);
    if (!card) {
        return makeCard(id, 'hand');
    }
    return card.facedown ? makeCard(id, 'hand', card.uuid) : card;
};

const putInPlay = (game, name, card) => {
    const placed = {
        ...card,
        location: 'play area',
        exhausted: card.type === 'creature',
        new: true
    };
    pileOf(game, name, 'play area').push(placed);
    return placed;
};

const creatures = (game, name) =>
    pileOf(game, name, 'play area').filter((card) => card.type === 'creature');

const discard = (game, name, card) => {
    for (const upgrade of card.upgrades ?? []) {
        pileOf(game, name, 'discard').push({ ...upgrade, location: 'discard', upgrades: [] });
    }
    pileOf(game, name, 'discard').push({
        ...card,
        location: 'discard',
        exhausted: false,
        tokens: {},
        upgrades: []
    });
};

export const moveCard = (game, name, uuid, source, target) => {
    const card = take(game, name, source, (one) => one.uuid === uuid);
    if (!card) {
        return;
    }
    if (target === 'hand') {
        toHand(game, name, card);
    } else if (target === 'play area') {
        putInPlay(game, name, card);
    } else if (target === 'discard') {
        discard(game, name, card);
    } else {
        if (target === 'deck') {
            game.players[name].numDeckCards = (game.players[name].numDeckCards ?? 0) + 1;
        }
        pileOf(game, name, target).unshift({ ...card, location: target, upgrades: [], tokens: {} });
    }
    log(game, who(name), ' moves ', card, ` from their ${source} to their ${target}`);
};

const playCard = (game, name, card) => {
    if (card.type === 'action') {
        discard(game, name, card);
        game.players[name].stats.amber += card.cardPrintedAmber ?? 0;
    } else if (card.type === 'upgrade') {
        const target = creatures(game, name)[0] ?? creatures(game, opponentOf(game, name))[0];
        if (!target) {
            discard(game, name, card);
        } else {
            target.upgrades = [...(target.upgrades ?? []), { ...card, location: 'play area' }];
        }
    } else {
        putInPlay(game, name, card);
    }
    log(game, who(name), ' plays ', card);
};

export const playDropped = (game, name, uuid, target) => {
    const card = take(game, name, 'hand', (one) => one.uuid === uuid);
    if (!card) {
        return;
    }
    if (target === 'discard') {
        discard(game, name, card);
        log(game, who(name), ' discards ', card);
        return;
    }
    playCard(game, name, card);
};

const fightWith = (game, name, card, target) => {
    card.exhausted = true;
    const id = (game.fights?.at(-1)?.id ?? 0) + 1;
    game.fights = [
        ...(game.fights ?? []),
        { id, attacker: card.uuid, defender: target.uuid }
    ].slice(-3);
    log(game, card, ' fights ', target);
    const sides = [
        [name, card, target],
        [opponentOf(game, name), target, card]
    ];
    for (const [owner, one, other] of sides) {
        const damage = (one.tokens?.damage ?? 0) + (other.modifiedPower ?? 1);
        one.tokens = { ...one.tokens, damage };
        const destroyed =
            damage >= (one.modifiedPower ?? 1) &&
            take(game, owner, 'play area', (it) => it.uuid === one.uuid);
        if (destroyed) {
            discard(game, owner, destroyed);
            log(game, one, ' is destroyed');
        }
    }
};

export const withUses = (game, name) => {
    const ready = (card) => card.type === 'creature' && !card.exhausted;
    const opponent = opponentOf(game, name);
    const targets = opponent ? creatures(game, opponent).map((card) => card.uuid) : [];
    for (const card of creatures(game, name).filter(ready)) {
        card.uses = {
            reap: !card.stunned,
            fight: card.stunned ? [] : targets,
            action: false,
            unstun: !!card.stunned
        };
    }
    return game;
};

const applyDropped = (game, name, uuid, use, targetUuid) => {
    const card = firstCreature(game, name, (one) => one.uuid === uuid && !one.exhausted);
    if (!card) {
        return;
    }
    card.exhausted = true;
    if (card.stunned) {
        card.stunned = false;
        log(game, who(name), ' removes the stun from ', card);
    } else if (use === 'reap') {
        gainAmber(game, name, 1);
        log(game, who(name), ' reaps with ', card);
    } else if (use === 'fight') {
        const target = firstCreature(
            game,
            opponentOf(game, name),
            (one) => one.uuid === targetUuid
        );
        if (target) {
            fightWith(game, name, card, target);
        }
    }
};

const drawCards = (game, name, count) => {
    for (let index = 0; index < count; index++) {
        toHand(game, name, fromDeck(game, name));
    }
    log(game, who(name), ` draws ${count} card${count === 1 ? '' : 's'}`);
};

const firstCreature = (game, name, test = () => true) => creatures(game, name).find(test);

const gainAmber = (game, name, amount) => {
    const stats = game.players[name].stats;
    stats.amber = Math.max(0, stats.amber + amount);
};

const forge = (game, name) => {
    const player = game.players[name];
    const colour = ['red', 'blue', 'yellow'].find((key) => !player.stats.keys[key]);
    if (!colour) {
        return;
    }
    player.stats.amber = Math.max(0, player.stats.amber - player.stats.keyCost);
    player.stats.keys = { ...player.stats.keys, [colour]: true };
    log(game, who(name), ` forges the ${colour} key`);
};

const shuffleDiscard = (game, name) => {
    const player = game.players[name];
    const cards = piles(game, name).discard ?? [];
    if (name === viewer) {
        pileOf(game, name, 'deck').push(...cards.map((card) => ({ ...card, location: 'deck' })));
    }
    player.numDeckCards = (player.numDeckCards ?? 0) + cards.length;
    player.cardPiles.discard = [];
    player.deckShuffles = (player.deckShuffles ?? 0) + 1;
    log(game, who(name), ' shuffles their discard pile into their deck');
};

const setPrompt = (player, prompt) =>
    Object.assign(player, {
        menuTitle: '',
        promptTitle: '',
        buttons: [],
        controls: [],
        selectCard: false,
        ...prompt
    });

const endGame = (game, winner) => {
    game.winner = winner;
    game.winReason = 'keys';
    game.finishedAt = new Date().toISOString();
    for (const player of Object.values(game.players)) {
        setPrompt(player, {
            menuTitle: { text: '{{player}} has won the game!', values: { player: winner } },
            promptTitle: 'Game Won',
            buttons: [
                { arg: 'continue', text: 'Continue Playing', command: 'menuButton', uuid: 'won' },
                {
                    arg: 'rematch-same-decks',
                    text: 'Rematch: Same Decks',
                    command: 'menuButton',
                    uuid: 'won'
                }
            ]
        });
    }
    addMessage(game, {
        alert: { type: 'success', message: [logArg(who(winner)), ' has won the game'] }
    });
};

const passTurn = (game) => {
    const active = Object.keys(game.players).find((name) => game.players[name].activePlayer);
    const next = opponentOf(game, active);
    for (const card of pileOf(game, active, 'play area')) {
        card.exhausted = false;
    }
    const short = 6 - (piles(game, active).hand?.length ?? 0);
    if (short > 0) {
        drawCards(game, active, short);
    }
    game.players[active].activePlayer = false;
    game.players[next].activePlayer = true;
    game.players[next].activeHouse = null;
    game.currentPhase = 'house';
    log(game, who(next), ' starts their turn');
};

const anyCard = (game, name) =>
    pileOf(game, name, 'play area').find((card) => card.type !== 'creature') ??
    pileOf(game, name, 'play area')[0];

export const mockActions = {
    Game: {
        pass: { label: 'Pass the turn', apply: (game) => passTurn(game) },
        house: {
            label: 'Choose a house',
            apply: (game, name) => {
                const player = game.players[name];
                const index = player.houses.indexOf(player.activeHouse);
                player.activeHouse = player.houses[(index + 1) % player.houses.length];
                game.currentPhase = 'main';
                log(game, who(name), ` chooses ${player.activeHouse} as their active house`);
            }
        },
        start: {
            label: 'Start the game',
            apply: (game) => {
                game.id = crypto.randomUUID();
                game.currentPhase = 'setup';
                game.startedAt = new Date(Date.now() - 1000).toISOString();
                Object.values(game.players).forEach((player) => (player.phase = 'setup'));
            }
        },
        win: { label: 'Win', apply: (game, name) => endGame(game, name) },
        lose: { label: 'Lose', apply: (game, name) => endGame(game, opponentOf(game, name)) },
        chat: {
            label: 'Chat',
            apply: (game, name) => chat(game, name, 'Good luck, have fun!')
        }
    },
    Cards: {
        draw: { label: 'Draw a card', apply: (game, name) => drawCards(game, name, 1) },
        refill: {
            label: 'Draw up to 6',
            apply: (game, name) =>
                drawCards(game, name, Math.max(1, 6 - (piles(game, name).hand?.length ?? 0)))
        },
        creature: {
            label: 'Play a creature',
            apply: (game, name) => playCard(game, name, fromHand(game, name, 'creature'))
        },
        artifact: {
            label: 'Play an artifact',
            apply: (game, name) => playCard(game, name, fromHand(game, name, 'artifact'))
        },
        action: {
            label: 'Play an action',
            apply: (game, name) => playCard(game, name, fromHand(game, name, 'action'))
        },
        attaching: {
            label: 'Start attaching an upgrade',
            apply: (game, name) => {
                const card = fromHand(game, name, 'upgrade');
                pileOf(game, name, 'hand').push({ ...card, beingAttached: true });
            }
        },
        upgrade: {
            label: 'Play an upgrade',
            apply: (game, name) => {
                const waiting = take(game, name, 'hand', (one) => one.beingAttached);
                const card = waiting
                    ? { ...waiting, beingAttached: false }
                    : fromHand(game, name, 'upgrade');
                playCard(game, name, card);
            }
        },
        discard: {
            label: 'Discard a card',
            apply: (game, name) => {
                const card = fromHand(game, name);
                discard(game, name, card);
                log(game, who(name), ' discards ', card);
            }
        },
        archive: {
            label: 'Archive a card',
            apply: (game, name) => {
                const card = fromHand(game, name);
                pileOf(game, name, 'archives').push({ ...card, location: 'archives' });
                log(game, who(name), ' archives a card');
            }
        },
        takeArchives: {
            label: 'Take archives',
            apply: (game, name) => {
                const archives = piles(game, name).archives ?? [];
                archives.forEach((card) => toHand(game, name, card));
                game.players[name].cardPiles.archives = [];
                log(game, who(name), ' takes their archives');
            }
        },
        purge: {
            label: 'Purge a card',
            apply: (game, name) => {
                const card = take(game, name, 'discard') ?? fromHand(game, name);
                pileOf(game, name, 'purged').push({ ...card, location: 'purged' });
                log(game, who(name), ' purges ', card);
            }
        },
        destroy: {
            label: 'Destroy a creature',
            apply: (game, name) => {
                const card = take(game, name, 'play area', (one) => one.type === 'creature');
                if (card) {
                    discard(game, name, card);
                    log(game, card, ' is destroyed');
                }
            }
        },
        destroyArtifact: {
            label: 'Destroy an artifact',
            apply: (game, name) => {
                const card = take(game, name, 'play area', (one) => one.type === 'artifact');
                if (card) {
                    discard(game, name, card);
                    log(game, card, ' is destroyed');
                }
            }
        },
        shuffle: {
            label: 'Shuffle discard in',
            apply: (game, name) => shuffleDiscard(game, name)
        }
    },
    Creatures: {
        reap: {
            label: 'Reap',
            apply: (game, name) => {
                const card = firstCreature(game, name, (one) => !one.exhausted);
                if (card) {
                    card.exhausted = true;
                    gainAmber(game, name, 1);
                    log(game, who(name), ' reaps with ', card);
                }
            }
        },
        fight: {
            label: 'Fight',
            apply: (game, name) => {
                const card = firstCreature(game, name, (one) => !one.exhausted);
                const target = firstCreature(game, opponentOf(game, name));
                if (card && target) {
                    fightWith(game, name, card, target);
                }
            }
        },
        exhaust: {
            label: 'Exhaust or ready',
            apply: (game, name) => {
                const card = anyCard(game, name);
                if (card) {
                    card.exhausted = !card.exhausted;
                }
            }
        },
        readyAll: {
            label: 'Ready all',
            apply: (game, name) =>
                pileOf(game, name, 'play area').forEach((card) => (card.exhausted = false))
        },
        capture: {
            label: 'Capture',
            apply: (game, name) => {
                const card = firstCreature(game, name);
                const from = game.players[opponentOf(game, name)].stats;
                if (card && from.amber > 0) {
                    from.amber -= 1;
                    card.tokens = { ...card.tokens, amber: (card.tokens.amber ?? 0) + 1 };
                    log(game, card, ' captures 1 amber');
                }
            }
        },
        stun: {
            label: 'Stun or unstun',
            apply: (game, name) => {
                const card = firstCreature(game, name);
                if (card) {
                    card.stunned = !card.stunned;
                }
            }
        }
    },
    Æmber: {
        gain: {
            label: 'Gain 1',
            apply: (game, name) => {
                gainAmber(game, name, 1);
                log(game, who(name), ' gains 1 amber');
            }
        },
        gainMany: { label: 'Gain 3', apply: (game, name) => gainAmber(game, name, 3) },
        lose: { label: 'Lose 1', apply: (game, name) => gainAmber(game, name, -1) },
        steal: {
            label: 'Steal 1',
            apply: (game, name) => {
                const from = game.players[opponentOf(game, name)].stats;
                if (from.amber > 0) {
                    from.amber -= 1;
                    gainAmber(game, name, 1);
                    log(game, who(name), ' steals 1 amber');
                }
            }
        },
        forge: { label: 'Forge a key', apply: (game, name) => forge(game, name) },
        chain: {
            label: 'Gain a chain',
            apply: (game, name) => (game.players[name].stats.chains += 1)
        },
        unchain: {
            label: 'Shed a chain',
            apply: (game, name) => {
                const stats = game.players[name].stats;
                stats.chains = Math.max(0, stats.chains - 1);
            }
        }
    }
};

export const applyMessage = (game, name, message, args) => {
    if (message === 'drop') {
        const [uuid, source, target, parentUuid] = args;
        if (game.manualMode && target === 'under') {
            const parent = Object.values(game.players)
                .flatMap((player) => player.cardPiles.cardsInPlay ?? [])
                .find((card) => card.uuid === parentUuid);
            const card = parent && take(game, name, source, (one) => one.uuid === uuid);
            if (card) {
                const hidden = ['hand', 'deck', 'archives'].includes(source);
                parent.childCards = [
                    ...(parent.childCards ?? []),
                    { ...(hidden ? facedown(card.uuid, name) : card), location: 'under' }
                ];
                log(game, who(name), ' places ', hidden ? 'a card' : card, ' under ', parent);
            }
        } else if (game.manualMode) {
            moveCard(game, name, uuid, source, target);
        } else if (source === 'hand') {
            playDropped(game, name, uuid, target);
        } else if (source === 'play area') {
            applyDropped(game, name, uuid, target, parentUuid);
        }
        return true;
    }
    if (message === 'cardClicked' && game.manualMode) {
        const card = pileOf(game, name, 'play area').find((one) => one.uuid === args[0]);
        if (card) {
            card.exhausted = !card.exhausted;
            return true;
        }
    }
    if (message === 'menuItemClick' && game.manualMode) {
        const [uuid, { command }] = args;
        const card = Object.values(game.players)
            .flatMap((player) => player.cardPiles.cardsInPlay ?? [])
            .find((one) => one.uuid === uuid);
        const token = { addDamage: 'damage', addAmber: 'amber', addPower: 'power' };
        const untoken = { remDamage: 'damage', remAmber: 'amber', remPower: 'power' };
        if (!card) {
            return false;
        }
        if (command === 'exhaust') {
            card.exhausted = !card.exhausted;
        } else if (command === 'stun') {
            card.stunned = !card.stunned;
        } else if (token[command]) {
            card.tokens = {
                ...card.tokens,
                [token[command]]: (card.tokens?.[token[command]] ?? 0) + 1
            };
        } else if (untoken[command] && card.tokens?.[untoken[command]]) {
            card.tokens = { ...card.tokens, [untoken[command]]: card.tokens[untoken[command]] - 1 };
        } else {
            return false;
        }
        return true;
    }
    if (message === 'changeStat' && game.manualMode) {
        const [stat, by] = args;
        const stats = game.players[name].stats;
        stats[stat] = Math.max(0, (stats[stat] ?? 0) + by);
        return true;
    }
    if (message === 'changeActiveHouse' && game.manualMode) {
        game.players[name].activeHouse = args[0];
        return true;
    }
    if (message === 'modifyKey' && game.manualMode) {
        const [colour, forged] = args;
        game.players[name].stats.keys = { ...game.players[name].stats.keys, [colour]: !forged };
        return true;
    }
    if (message === 'menuButton' && game.winner) {
        delete game.winner;
        Object.values(game.players).forEach((player) =>
            setPrompt(player, {
                menuTitle: 'Choose a card to play, discard or use',
                promptTitle: 'Play phase'
            })
        );
        return true;
    }
    if (message === 'clickTide' && game.players[name]?.canRaiseTide) {
        for (const [playerName, player] of Object.entries(game.players)) {
            player.stats.tide = playerName === name ? 'high' : 'low';
            player.canRaiseTide = false;
        }
        game.players[name].stats.chains = (game.players[name].stats.chains || 0) + 3;
        log(game, { name, argType: 'player' }, ' raises the tide, gaining 3 chains');
        return true;
    }
    if (message === 'chat') {
        chat(game, name, args[0]);
        return true;
    }
    return false;
};

export const asSpectator = (game) => {
    const watched = structuredClone(game);
    for (const [name, player] of Object.entries(watched.players)) {
        player.cardPiles.hand = (player.cardPiles.hand ?? []).map((card) =>
            facedown(card.uuid, name)
        );
        player.cardPiles.deck = [];
        setPrompt(player, { menuTitle: '' });
    }
    watched.spectators = [{ id: spectatorName, name: spectatorName }];
    return watched;
};

const longText =
    'This is a much longer piece of text than any prompt usually has, to see where it wraps';
export const withLongText = (game) => {
    const long = structuredClone(game);
    for (const player of Object.values(long.players)) {
        if (player.menuTitle) {
            player.menuTitle = `${longText}: ${
                typeof player.menuTitle === 'string' ? player.menuTitle : 'choose'
            }`;
        }
        player.buttons = (player.buttons ?? []).map((button) => ({
            ...button,
            text: `${button.text} (${longText})`
        }));
    }
    log(long, who(viewer), ` ${longText}, and then some more to make the log line wrap twice.`);
    return long;
};

export const opponentName = (game) => opponentOf(game, viewer);
