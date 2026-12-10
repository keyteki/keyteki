import {
    applyPredictions,
    predictionFor,
    predictions
} from '../../client/Components/GameBoard/predictions.js';

const user = { username: 'me' };
const spectator = { username: 'watcher' };

const gameState = () => ({
    muteSpectators: false,
    manualMode: false,
    messages: [],
    players: {
        me: {
            promptId: 'p1',
            selectToggle: { limit: 2 },
            optionSettings: { orderForcedAbilities: false },
            buttons: [
                { text: 'Done', command: 'menuButton', arg: 'done', uuid: 'p1' },
                { text: 'Cancel', command: 'menuButton', arg: 'cancel', uuid: 'p1' }
            ],
            cardPiles: {
                hand: [
                    { uuid: 'chosen', selectable: true, selected: false },
                    { uuid: 'ordered', selectable: true, selected: true, order: 1 },
                    { uuid: 'idle', selectable: false },
                    { uuid: 'playable', canPlay: true }
                ]
            }
        },
        them: { cardPiles: { hand: [{ uuid: 'theirs', selectable: true, selected: false }] } }
    }
});

const predict = (state, message, args, who = user) =>
    [predictionFor(message, args, state, who)].flat().filter(Boolean);

const predicted = (state, ...sends) =>
    applyPredictions(
        state,
        sends.flatMap(([message, args], index) =>
            predict(state, message, args).map((one) => ({ ...one, seq: index + 1 }))
        ),
        user.username
    );

const card = (state, uuid) =>
    Object.values(state.players)
        .flatMap((player) => player.cardPiles.hand)
        .find((one) => one.uuid === uuid);

describe('predictions', function () {
    beforeEach(function () {
        predictions.reset();
    });

    it('toggles the selection of a card that can be selected', function () {
        const state = predicted(gameState(), ['cardClicked', ['chosen']]);

        expect(card(state, 'chosen').selected).toBe(true);
    });

    it('toggles back on a second click', function () {
        const state = predicted(
            gameState(),
            ['cardClicked', ['chosen']],
            ['cardClicked', ['chosen']]
        );

        expect(card(state, 'chosen').selected).toBe(false);
    });

    it('predicts no selection when the prompt does not say a click toggles the card', function () {
        const base = gameState();
        delete base.players.me.selectToggle;

        expect(predict(base, 'cardClicked', ['chosen']).map((one) => one.kind)).toEqual(['press']);
    });

    it('adds no card past the limit, but still takes one away', function () {
        const base = gameState();
        base.players.me.selectToggle = { limit: 1 };

        expect(card(predicted(base, ['cardClicked', ['chosen']]), 'chosen').selected).toBe(false);
        expect(card(predicted(base, ['cardClicked', ['ordered']]), 'ordered').selected).toBe(false);
    });

    it('numbers an ordered choice as the server does', function () {
        const base = gameState();
        base.players.me.selectOrder = true;
        const state = predicted(base, ['cardClicked', ['chosen']]);

        expect(card(state, 'chosen').order).toBe(2);
    });

    it('presses a card whose click does something, and none that cannot', function () {
        const state = predicted(
            gameState(),
            ['cardClicked', ['playable']],
            ['cardClicked', ['idle']]
        );

        expect(card(state, 'playable').pressed).toBe(true);
        expect(card(state, 'idle').pressed).toBeUndefined();
    });

    it('presses any card in manual mode', function () {
        const base = { ...gameState(), manualMode: true };

        expect(card(predicted(base, ['cardClicked', ['idle']]), 'idle').pressed).toBe(true);
    });

    it('predicts nothing for someone not playing', function () {
        expect(predict(gameState(), 'cardClicked', ['chosen'], spectator)).toEqual([]);
        expect(predict(gameState(), 'menuButton', ['done', 'p1'], spectator)).toEqual([]);
    });

    it('marks only the button pressed', function () {
        const state = predicted(gameState(), ['menuButton', ['done', 'p1']]);

        expect(state.players.me.buttons.map((button) => !!button.pending)).toEqual([true, false]);
    });

    it('marks no button from a prompt that has closed', function () {
        const state = predicted(gameState(), ['menuButton', ['done', 'old']]);

        expect(state.players.me.buttons.some((button) => button.pending)).toBe(false);
    });

    it('shows a chat message before the server has it', function () {
        const state = predicted(gameState(), ['chat', ['hello']]);

        expect(state.messages.at(-1)).toMatchObject({
            pending: true,
            message: [{ name: 'me', argType: 'player' }, ' ', 'hello']
        });
    });

    it('does not predict chat commands, empty messages or muted spectators', function () {
        const muted = { ...gameState(), muteSpectators: true };

        expect(predict(gameState(), 'chat', ['/manual'])).toEqual([]);
        expect(predict(gameState(), 'chat', ['  '])).toEqual([]);
        expect(predict(muted, 'chat', ['hi'], spectator)).toEqual([]);
    });

    it('changes an option the player has, and adds none they do not', function () {
        const state = predicted(
            gameState(),
            ['toggleOptionSetting', ['orderForcedAbilities', true]],
            ['toggleOptionSetting', ['made-up', true]]
        );

        expect(state.players.me.optionSettings).toEqual({ orderForcedAbilities: true });
    });

    it('settles as the server would, with nothing left pressed or pending', function () {
        const base = gameState();
        const list = [
            ...predict(base, 'cardClicked', ['playable']),
            ...predict(base, 'menuButton', ['done', 'p1']),
            ...predict(base, 'chat', ['hi'])
        ];
        const state = applyPredictions(base, list, 'me', true);

        expect(card(state, 'playable').pressed).toBeUndefined();
        expect(state.players.me.buttons[0].pending).toBeUndefined();
        expect(state.messages.at(-1).pending).toBeUndefined();
    });

    it('leaves the state alone with nothing predicted', function () {
        const base = gameState();

        expect(applyPredictions(base, [], 'me')).toBe(base);
    });

    it('drops predictions once their message is handled', function () {
        predictions.add(1, { kind: 'press', uuid: 'a' });
        predictions.add(2, [
            { kind: 'press', uuid: 'b' },
            { kind: 'select', uuid: 'b' }
        ]);
        predictions.handled(1);

        expect(predictions.list().map((one) => one.seq)).toEqual([2, 2]);
    });
});
