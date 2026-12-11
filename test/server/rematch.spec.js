const Lobby = require('../../server/lobby');
const PendingGame = require('../../server/pendinggame');

const person = (username) => ({ username, blockList: [], permissions: {}, isBot: false });

describe('rematch', function () {
    beforeEach(function () {
        this.alice = person('alice');
        this.bob = person('bob');
        this.handoffs = [];
        this.lobby = Object.assign(Object.create(Lobby.prototype), {
            games: {},
            sockets: {},
            users: {},
            socketsByName: {},
            broadcastGameMessage: vi.fn(),
            broadcastUserMessage: vi.fn(),
            sendGameState: vi.fn(),
            sendHandoff: vi.fn((socket) => this.handoffs.push(socket.user.username)),
            router: { startGame: () => ({ identity: 'node' }) },
            onSelectDeck: vi.fn(async (socket, gameId, deckId) =>
                this.lobby.games[gameId].selectDeck(socket.user.username, { id: deckId })
            )
        });
        this.connect = (user, id) => {
            const socket = { id, user, joinChannel: vi.fn(), send: vi.fn() };
            this.lobby.sockets[id] = socket;
            this.lobby.users[user.username] = user;
            this.lobby.socketsByName[user.username] = socket;
            return socket;
        };
        this.aliceSocket = this.connect(this.alice, 'alice-1');
        this.bobSocket = this.connect(this.bob, 'bob-1');

        this.game = new PendingGame(this.alice, { name: 'game', gameFormat: 'normal' });
        this.game.newGame('alice-1', this.alice, undefined, true);
        this.game.join('bob-1', this.bob);
        this.game.selectDeck('alice', { id: 1 });
        this.game.selectDeck('bob', { id: 2 });
        this.game.started = true;
        this.lobby.games[this.game.id] = this.game;

        this.rematch = async () => {
            this.lobby.onGameRematch({
                gameId: this.game.id,
                players: [
                    { name: 'alice', wins: 1 },
                    { name: 'bob', wins: 0 }
                ]
            });
            await new Promise((resolve) => setImmediate(resolve));
            return Object.values(this.lobby.games)[0];
        };
    });

    it('should hand both players off to the new game', async function () {
        const game = await this.rematch();
        expect(Object.keys(game.players).sort()).toEqual(['alice', 'bob']);
        expect(this.handoffs.sort()).toEqual(['alice', 'bob']);
    });

    it('should keep a player whose old lobby socket closes after the new one connects', async function () {
        this.connect(this.bob, 'bob-2');
        this.lobby.onSocketDisconnected(this.bobSocket, 'ping timeout');
        const game = await this.rematch();
        expect(Object.keys(game.players).sort()).toEqual(['alice', 'bob']);
        expect(this.handoffs.sort()).toEqual(['alice', 'bob']);
    });

    it('should fall back to a remaining lobby socket when the latest one closes', async function () {
        const latest = this.connect(this.bob, 'bob-2');
        this.lobby.onSocketDisconnected(latest, 'transport close');
        const game = await this.rematch();
        expect(Object.keys(game.players).sort()).toEqual(['alice', 'bob']);
        expect(this.lobby.broadcastUserMessage).not.toHaveBeenCalled();
    });

    it('should forget a player once their last lobby socket closes', function () {
        this.lobby.onSocketDisconnected(this.bobSocket, 'transport close');
        expect(this.lobby.users.bob).toBeUndefined();
        expect(this.lobby.socketsByName.bob).toBeUndefined();
        expect(this.lobby.broadcastUserMessage).toHaveBeenCalledWith(this.bob, 'userleft');
    });
});
