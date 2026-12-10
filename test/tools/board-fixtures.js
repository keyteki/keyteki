// Plays each game in board-scenarios.js and saves what test0 is sent, for the dev board (/dev/board).
//
//   npm run board:fixtures
const fs = require('fs');
const path = require('path');

const logger = require('../../server/log.js');
const { inspectScenario, runScenario } = require('../../server/devtools/scenario/runner.js');

const scenarios = path.resolve(__dirname, 'board-scenarios.js');
const out = path.resolve(__dirname, '../../client/dev/boardFixtures.json');
const viewer = 'test0';
const router = { sendGameState: () => {}, handleError: (_game, error) => logger.error(error) };

const cardsIn = (value, found = new Map()) => {
    if (Array.isArray(value)) {
        value.forEach((item) => cardsIn(item, found));
    } else if (value && typeof value === 'object') {
        if (typeof value.id === 'string' && typeof value.uuid === 'string' && value.name) {
            found.set(value.id, {
                id: value.id,
                name: value.name,
                type: value.type,
                house: value.printedHouse || value.house
            });
        }
        Object.values(value).forEach((item) => cardsIn(item, found));
    }
    return found;
};

// The card menus the server sends in manual mode, which the dev board's manual mode puts on
const menusIn = (value, found = {}) => {
    if (Array.isArray(value)) {
        value.forEach((item) => menusIn(item, found));
    } else if (value && typeof value === 'object') {
        if (typeof value.uuid === 'string' && Array.isArray(value.menu) && value.menu.length > 0) {
            found[value.uuid] = value.menu;
        }
        Object.values(value).forEach((item) => menusIn(item, found));
    }
    return found;
};

const fixtures = {};
for (const { fullName } of inspectScenario(scenarios).tests) {
    const name = fullName.split(' > ').pop();
    const game = runScenario(`${scenarios}#${fullName}`, { router });
    const state = JSON.parse(JSON.stringify(game.getState(viewer)));
    game.manualMode = true;
    const menus = menusIn(JSON.parse(JSON.stringify(game.getState(viewer))));
    fixtures[name] = { game: state, menus, cards: Object.fromEntries(cardsIn(state)) };
}

fs.writeFileSync(out, JSON.stringify(fixtures));
logger.info(`Wrote ${Object.keys(fixtures).join(', ')} to ${path.relative(process.cwd(), out)}`);
