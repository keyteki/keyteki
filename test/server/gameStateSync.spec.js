const { produce } = require('immer');
const jsondiffpatch = require('jsondiffpatch').create({
    objectHash: (obj, index) => obj.uuid || obj.name || obj.id || obj._id || '$$index:' + index
});

const GameServer = require('../../server/gamenode/gameserver.js');

describe('sending game state', function () {
    let board;
    let game;
    let sent;
    let client;

    let server;
    const send = () => server.sendGameState(game);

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
        server = Object.assign(Object.create(GameServer.prototype), {
            handledMessages: new WeakMap()
        });
        board = {
            started: true,
            currentPhase: 'main',
            players: { player1: { cards: [{ uuid: 'a', exhausted: false }] } }
        };
        sent = [];
        const player1 = {
            name: 'player1',
            socket: {
                user: { username: 'player1' },
                send: (message, payload) => {
                    sent.push(message);
                    receive(message, JSON.parse(JSON.stringify(payload)));
                }
            }
        };
        game = {
            id: 'game',
            jsonForUsers: {},
            gameChat: { messages: [] },
            playersAndSpectators: { player1 },
            commands: { cardClicked: () => {} },
            moveMarker: () => {},
            noteMoveSince: () => {},
            continue: () => {},
            getPlayersAndSpectators: () => game.playersAndSpectators,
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

    describe('handled messages', function () {
        const message = (...args) =>
            server.onGameMessage(game.playersAndSpectators.player1.socket, ...args);

        beforeEach(function () {
            server.games = { game };
        });

        it('starts at none handled', function () {
            send();

            expect(client.handledMessages).toBe(0);
        });

        it('answers each message with the count handled from that socket', function () {
            send();
            message('cardClicked', 'a');
            message('cardClicked', 'a');

            expect(client.handledMessages).toBe(2);
        });

        it('answers a message that is not a game command', function () {
            send();
            message('notACommand');

            expect(sent).toEqual(['gamestate', 'gamestatediff']);
            expect(client.handledMessages).toBe(1);
        });

        it('answers a message that is not a game command to its sender alone', function () {
            const other = [];
            game.playersAndSpectators.player2 = {
                name: 'player2',
                socket: {
                    user: { username: 'player2' },
                    send: (sentMessage) => other.push(sentMessage)
                }
            };
            send();
            message('notACommand');

            expect(other).toEqual(['gamestate']);
        });

        it('starts again from none on a new socket', function () {
            send();
            message('cardClicked', 'a');
            game.playersAndSpectators.player1.socket = {
                ...game.playersAndSpectators.player1.socket
            };
            game.jsonForUsers.player1 = undefined;
            send();

            expect(client.handledMessages).toBe(0);
        });
    });

    describe('a resync', function () {
        beforeEach(function () {
            vi.useFakeTimers();
            server.games = { game };
            this.socket = game.playersAndSpectators.player1.socket;
            send();
            sent = [];
        });

        afterEach(function () {
            vi.useRealTimers();
        });

        it('sends the whole state again', function () {
            server.onResync(this.socket);
            vi.advanceTimersByTime(0);

            expect(sent).toEqual(['gamestate']);
        });

        it('is sent once a second at most, without losing a request', function () {
            server.onResync(this.socket);
            vi.advanceTimersByTime(0);
            server.onResync(this.socket);
            server.onResync(this.socket);
            vi.advanceTimersByTime(999);
            expect(sent).toEqual(['gamestate']);

            vi.advanceTimersByTime(1);
            expect(sent).toEqual(['gamestate', 'gamestate']);
        });
    });
});
