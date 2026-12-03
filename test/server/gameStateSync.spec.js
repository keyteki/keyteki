const { produce } = require('immer');
const jsondiffpatch = require('jsondiffpatch').create({
    objectHash: (obj, index) => obj.uuid || obj.name || obj.id || obj._id || '$$index:' + index
});

const GameServer = require('../../server/gamenode/GameServer.js');

describe('sending game state', function () {
    let board;
    let game;
    let sent;
    let client;

    const send = () => GameServer.prototype.sendGameState.call({}, game);

    const receive = (message, payload) => {
        if (message === 'gamestate') {
            client = payload;
        } else {
            client = produce(client, (draft) => {
                jsondiffpatch.patch(draft, payload);
            });
        }
    };

    beforeEach(function () {
        board = {
            started: true,
            currentPhase: 'main',
            players: { player1: { cards: [{ uuid: 'a', exhausted: false }] } }
        };
        sent = [];
        game = {
            jsonForUsers: {},
            gameChat: { messages: [] },
            getPlayersAndSpectators: () => ({
                player1: {
                    name: 'player1',
                    socket: {
                        send: (message, payload) => {
                            sent.push(message);
                            receive(message, JSON.parse(JSON.stringify(payload)));
                        }
                    }
                }
            }),
            getState: () => ({
                ...JSON.parse(JSON.stringify(board)),
                messages: game.gameChat.messages
            })
        };
    });

    it('sends the whole state first, then only what changed', function () {
        game.gameChat.messages.push({ id: 'm1', message: 'first' });
        send();
        board.players.player1.cards[0].exhausted = true;
        board.currentPhase = 'ready';
        game.gameChat.messages.push({ id: 'm2', message: 'second' });
        send();

        expect(sent).toEqual(['gamestate', 'gamestatediff']);
        expect(client.players.player1.cards[0].exhausted).toBe(true);
        expect(client.currentPhase).toBe('ready');
        expect(client.messages.map((message) => message.id)).toEqual(['m1', 'm2']);
    });

    it('keeps unchanged parts of the state when patching', function () {
        board.players.player2 = { cards: [{ uuid: 'b' }] };
        send();
        const before = client;
        board.players.player1.cards[0].exhausted = true;
        send();

        expect(client.players.player2).toBe(before.players.player2);
        expect(client.players.player1).not.toBe(before.players.player1);
    });

    it('sends nothing when nothing changed', function () {
        send();
        send();

        expect(sent).toEqual(['gamestate']);
    });

    it('sends the whole state again once the baseline is dropped', function () {
        send();
        game.jsonForUsers.player1 = undefined;
        send();

        expect(sent).toEqual(['gamestate', 'gamestate']);
    });
});
