const jwt = require('jsonwebtoken');

const GameFlowWrapper = require('../helpers/gameflowwrapper.js');
const GameServer = require('../../server/gamenode/gameserver.js');

const minutes = (count) => count * 60 * 1000;

describe('players losing their connection to a game', function () {
    let game;
    let player1;
    let player2;

    const log = () => game.getPlainTextLog();
    const awayFor = (player, ms) => {
        player.socket = undefined;
        player.disconnectedAt = new Date(Date.now() - ms);
    };

    beforeEach(function () {
        game = new GameFlowWrapper({}).game;
        player1 = game.getPlayerByName('player1');
        player2 = game.getPlayerByName('player2');
        player1.socket = { id: 'socket1' };
        player2.socket = { id: 'socket2' };
    });

    describe('a failed connection', function () {
        it('does not finish a started game', function () {
            player1.socket = undefined;

            game.failedConnect('player1');

            expect(game.finishedAt).toBeFalsy();
            expect(player1.disconnectedAt).toBeInstanceOf(Date);
            expect(log()).toContain('player1 has failed to connect to the game');
        });

        it('is ignored for a player who is connected', function () {
            game.failedConnect('player1');

            expect(player1.disconnectedAt).toBeFalsy();
            expect(log()).not.toContain('failed to connect');
        });

        it('keeps the time a player was first missed', function () {
            awayFor(player1, minutes(2));
            const since = player1.disconnectedAt;

            game.failedConnect('player1');

            expect(player1.disconnectedAt).toBe(since);
        });
    });

    describe('an empty game', function () {
        it('is not empty while both players have been away a few minutes', function () {
            awayFor(player1, minutes(4));
            awayFor(player2, minutes(4));

            expect(game.isEmpty()).toBe(false);
        });

        it('is empty once both players have been away a long while', function () {
            awayFor(player1, minutes(6));
            awayFor(player2, minutes(6));

            expect(game.isEmpty()).toBe(true);
        });

        it('is empty once one player has left and the other has been away a long while', function () {
            player1.left = true;
            awayFor(player2, minutes(6));

            expect(game.isEmpty()).toBe(true);
        });

        it('is not empty while a player is connected', function () {
            awayFor(player1, minutes(60));

            expect(game.isEmpty()).toBe(false);
        });
    });

    describe('the table being told', function () {
        it('says nothing when a player first drops', function () {
            game.disconnect('player1');

            expect(player1.disconnectedAt).toBeInstanceOf(Date);
            expect(log()).not.toContain('disconnected');
        });

        it('says a player has gone once they have stayed away', function () {
            game.disconnect('player1');

            expect(game.announceDisconnect('player1', player1.disconnectedAt)).toBe(true);
            expect(log()).toContain('player1 has disconnected');
        });

        it('says nothing of a player who came back in time', function () {
            game.disconnect('player1');
            const since = player1.disconnectedAt;
            game.reconnect({ id: 'socket3' }, 'player1');

            expect(game.announceDisconnect('player1', since)).toBe(false);
            expect(log()).not.toContain('disconnected');
            expect(log()).not.toContain('reconnected');
        });

        it('says nothing of an earlier drop once a player has dropped again', function () {
            game.disconnect('player1');
            const since = player1.disconnectedAt;
            game.reconnect({ id: 'socket3' }, 'player1');
            game.disconnect('player1');
            player1.disconnectedAt = new Date(since.getTime() + 1);

            expect(game.announceDisconnect('player1', since)).toBe(false);
        });

        it('says a player is back only when their going was announced', function () {
            game.disconnect('player1');
            game.announceDisconnect('player1', player1.disconnectedAt);
            game.reconnect({ id: 'socket3' }, 'player1');

            expect(log()).toContain('player1 has reconnected');
            expect(player1.disconnectAnnounced).toBe(false);
        });
    });
});

describe('the game node', function () {
    let server;
    let game;

    beforeEach(function () {
        server = Object.assign(Object.create(GameServer.prototype), {
            configService: { getValue: () => 'secret' },
            games: {},
            gameSocket: { send: vi.fn() },
            handledMessages: new WeakMap(),
            lastOutageAt: 0,
            recentDrops: new Map()
        });
        server.sendGameState = vi.fn();
        game = new GameFlowWrapper({}).game;
        server.games[game.id] = game;
    });

    describe('handshake', function () {
        const handshake = (auth) => {
            const socket = { handshake: { auth, query: {} }, request: {} };
            const next = vi.fn();
            server.handshake(socket, next);
            return { next, socket };
        };

        it('refuses a socket with no token, so the client can retry', function () {
            const { next } = handshake({});

            expect(next).toHaveBeenCalledWith(expect.any(Error));
        });

        it('refuses a socket with a bad token', function () {
            const { next } = handshake({ token: jwt.sign({ username: 'player1' }, 'wrong') });

            expect(next).toHaveBeenCalledWith(expect.any(Error));
        });

        it('lets a socket with a good token in', function () {
            const { next, socket } = handshake({
                token: jwt.sign({ username: 'player1' }, 'secret')
            });

            expect(next).toHaveBeenCalledWith();
            expect(socket.request.user.username).toBe('player1');
        });
    });

    describe('a dropped socket', function () {
        let socket;
        let player1;

        beforeEach(function () {
            vi.useFakeTimers();
            player1 = game.getPlayerByName('player1');
            socket = { id: 'socket1', user: { username: 'player1' } };
            player1.id = socket.id;
            player1.socket = socket;
            game.getPlayerByName('player2').socket = { id: 'socket2' };
        });

        afterEach(function () {
            vi.useRealTimers();
        });

        it('is announced only after a few seconds', function () {
            server.onSocketDisconnected(socket, 'transport close');
            vi.advanceTimersByTime(9000);
            expect(game.getPlainTextLog()).not.toContain('player1 has disconnected');

            vi.advanceTimersByTime(1000);
            expect(game.getPlainTextLog()).toContain('player1 has disconnected');
        });

        it('is not announced when the player is back in time', function () {
            server.onSocketDisconnected(socket, 'transport close');
            game.reconnect({ id: 'socket3' }, 'player1');
            vi.advanceTimersByTime(10000);

            expect(game.getPlainTextLog()).not.toContain('player1 has disconnected');
        });

        it('leaves the game open when both players drop', function () {
            server.onSocketDisconnected(socket, 'transport close');
            game.disconnect('player2');
            vi.advanceTimersByTime(minutes(1));

            server.clearStaleAndFinishedGames();

            expect(server.games[game.id]).toBe(game);
        });
    });

    describe('a player still playing', function () {
        const socket = { id: 'socket1', user: { username: 'player1' } };

        beforeEach(function () {
            game.notePlayerEvent = vi.fn();
            game.continue = vi.fn();
        });

        it('is not shown by chat, so a stalling player cannot taunt their way out', function () {
            server.onGameMessage(socket, 'chat', 'still here');

            expect(game.notePlayerEvent).not.toHaveBeenCalled();
        });

        it('is shown by a move the game takes', function () {
            game.commands.cardClicked = () => game.addMessage('player1 plays a card');

            server.onGameMessage(socket, 'cardClicked', 'uuid');

            expect(game.notePlayerEvent).toHaveBeenCalledWith('player1');
        });

        it('is not shown by a command the game refuses', function () {
            server.onGameMessage(socket, 'forcePass');
            server.onGameMessage(socket, 'claimWin');

            expect(game.notePlayerEvent).not.toHaveBeenCalled();
        });
    });

    describe('the sweep', function () {
        it('sends a changed claim without restarting the prompt clock', function () {
            game.checkInactivity = () => false;
            game.checkAbandonment = () => true;
            game.continue = vi.fn();

            server.clearStaleAndFinishedGames();

            expect(game.continue).not.toHaveBeenCalled();
            expect(server.sendGameState).toHaveBeenCalledWith(game);
        });
    });

    describe('an outage', function () {
        const addGames = (count) => {
            for (let index = 0; index < count; index++) {
                const other = new GameFlowWrapper({}).game;
                other.id = `other${index}`;
                for (const player of other.getPlayers()) {
                    player.socket = { id: `${other.id}${player.name}` };
                }
                server.games[other.id] = other;
            }
        };

        it('is noted when many players drop together', function () {
            addGames(2);
            const now = Date.now();
            for (let index = 0; index < 4; index++) {
                server.noteDrop(`player${index}`, now + index);
            }

            expect(server.lastOutageAt).toBe(now + 3);
        });

        it('is not noted for one player dropping again and again', function () {
            addGames(1);
            const now = Date.now();
            for (let index = 0; index < 6; index++) {
                server.noteDrop('player1', now + index);
            }

            expect(server.lastOutageAt).toBe(0);
        });

        it('is not noted for a few drops among many players', function () {
            addGames(10);
            const now = Date.now();
            for (let index = 0; index < 4; index++) {
                server.noteDrop(`player${index}`, now + index);
            }

            expect(server.lastOutageAt).toBe(0);
        });

        it('is not noted for drops spread out over time', function () {
            addGames(1);
            const now = Date.now();
            for (let index = 0; index < 4; index++) {
                server.noteDrop(`player${index}`, now + index * 60 * 1000);
            }

            expect(server.lastOutageAt).toBe(0);
        });
    });
});
