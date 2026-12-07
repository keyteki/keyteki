import boardFixtures from '../../client/dev/boardFixtures.json';
import {
    applyMessage,
    asSpectator,
    mockActions,
    opponentName,
    viewer
} from '../../client/dev/mockActions.js';

const mid = () => structuredClone(boardFixtures.mid.game);
const pile = (game, name, key) => game.players[name].cardPiles[key];

describe('mock board actions', function () {
    it('draws the top card of your deck into your hand', function () {
        const game = mid();
        const top = pile(game, viewer, 'deck')[0];
        mockActions.Cards.draw.apply(game, viewer);

        expect(pile(game, viewer, 'hand').at(-1).uuid).toBe(top.uuid);
        expect(game.players[viewer].numDeckCards).toBe(
            boardFixtures.mid.game.players[viewer].numDeckCards - 1
        );
    });

    it('draws a card face down for the opponent', function () {
        const game = mid();
        const name = opponentName(game);
        mockActions.Cards.draw.apply(game, name);

        expect(pile(game, name, 'hand').at(-1).facedown).toBe(true);
    });

    it('plays a creature from hand exhausted, keeping its uuid so it flies', function () {
        const game = mid();
        const creature = pile(game, viewer, 'hand').find((card) => card.type === 'creature');
        mockActions.Cards.creature.apply(game, viewer);

        expect(pile(game, viewer, 'cardsInPlay').at(-1)).toMatchObject({
            uuid: creature.uuid,
            exhausted: true
        });
    });

    it('turns an opponent’s face-down card into the creature they play', function () {
        const game = mid();
        const name = opponentName(game);
        const back = pile(game, name, 'hand')[0];
        mockActions.Cards.creature.apply(game, name);

        expect(pile(game, name, 'cardsInPlay').at(-1)).toMatchObject({
            uuid: back.uuid,
            type: 'creature'
        });
    });

    it('destroys a creature with its upgrades into the discard pile', function () {
        const game = mid();
        const troll = pile(game, viewer, 'cardsInPlay')[0];
        mockActions.Cards.destroy.apply(game, viewer);

        const discard = pile(game, viewer, 'discard').map((card) => card.uuid);
        expect(discard).toContain(troll.uuid);
        expect(discard).toContain(troll.upgrades[0].uuid);
    });

    it('forges a key for the key cost', function () {
        const game = mid();
        game.players[viewer].stats.amber = 7;
        mockActions.Æmber.forge.apply(game, viewer);

        expect(game.players[viewer].stats).toMatchObject({
            amber: 1,
            keys: { red: true, blue: true, yellow: false }
        });
    });

    it('counts a shuffle', function () {
        const game = mid();
        mockActions.Cards.shuffle.apply(game, viewer);

        expect(game.players[viewer].deckShuffles).toBe(
            boardFixtures.mid.game.players[viewer].deckShuffles + 1
        );
        expect(pile(game, viewer, 'discard')).toEqual([]);
    });

    it('plays a card dropped on the play area', function () {
        const game = mid();
        const creature = pile(game, viewer, 'hand').find((card) => card.type === 'creature');

        expect(applyMessage(game, viewer, 'drop', [creature.uuid, 'hand', 'play area'])).toBe(true);
        expect(pile(game, viewer, 'cardsInPlay').at(-1).uuid).toBe(creature.uuid);
    });

    it('moves any card in manual mode', function () {
        const game = { ...mid(), manualMode: true };
        const card = pile(game, viewer, 'discard')[0];
        applyMessage(game, viewer, 'drop', [card.uuid, 'discard', 'archives']);

        expect(pile(game, viewer, 'archives')[0].uuid).toBe(card.uuid);
    });

    it('ends the game and continues it', function () {
        const game = mid();
        mockActions.Game.win.apply(game, viewer);
        expect(game.winner).toBe(viewer);

        applyMessage(game, viewer, 'menuButton', ['continue']);
        expect(game.winner).toBeUndefined();
    });

    it('raises the tide for 3 chains', function () {
        const game = structuredClone(boardFixtures.shared.game);
        const chains = game.players[viewer].stats.chains;
        expect(applyMessage(game, viewer, 'clickTide', [])).toBe(true);

        expect(game.players[viewer].stats.tide).toBe('high');
        expect(game.players[opponentName(game)].stats.tide).toBe('low');
        expect(game.players[viewer].stats.chains).toBe(chains + 3);
        expect(applyMessage(game, viewer, 'clickTide', [])).toBe(false);
    });

    it('hides both hands from a spectator', function () {
        const watched = asSpectator(mid());

        expect(pile(watched, viewer, 'hand').every((card) => card.facedown)).toBe(true);
    });
});
