const db = require('../../server/db');
const Game = require('../../server/game/game');
const Lobby = require('../../server/lobby');
const PendingGame = require('../../server/pendinggame');
const User = require('../../server/models/User');
const GameService = require('../../server/services/GameService');
const UserService = require('../../server/services/UserService');
const { summarise, nameOpponents } = require('../../server/services/UserStatsService');

const person = (username) => new User({ username, permissions: {}, blockList: [] });
const bot = (username) =>
    new User({ username, permissions: { isBot: true, isSupporter: true }, blockList: [] });

const openGame = (owner, details = {}) => {
    const game = new PendingGame(owner, { gameFormat: 'normal', gameType: 'casual', ...details });
    game.newGame(`${owner.username}-socket`, owner, undefined, true);

    return game;
};

describe('Bot players', function () {
    describe('User', function () {
        it('should give bots the bot role ahead of any badge', function () {
            expect(bot('robo').role).toBe('bot');
            expect(person('alice').role).toBe('user');
        });
    });

    describe('PendingGame', function () {
        it('should let a bot join a game that allows bots', function () {
            const game = openGame(person('alice'));

            expect(game.join('robo-socket', bot('robo'))).toBeUndefined();
            expect(game.hasBot()).toBe(true);
        });

        it("should stop a bot joining a game that doesn't allow bots", function () {
            const game = openGame(person('alice'), { allowBots: false });

            expect(game.join('robo-socket', bot('robo'))).toBe(
                'This game does not allow bot opponents'
            );
            expect(game.hasBot()).toBe(false);
        });

        it('should say in the chat that the player who joined is a bot', function () {
            const game = openGame(person('alice'));

            game.join('robo-socket', bot('robo'));

            const text = JSON.stringify(game.gameChat.messages);
            expect(text).toContain('is an AI bot, not a person');
        });

        it('should not mention bots when a person joins', function () {
            const game = openGame(person('alice'));

            game.join('bob-socket', person('bob'));

            expect(JSON.stringify(game.gameChat.messages)).not.toContain('AI bot');
            expect(game.hasBot()).toBe(false);
        });
    });

    describe('quick join', function () {
        beforeEach(function () {
            this.lobby = {
                games: {},
                findGameForUser: vi.fn(),
                sendGameState: vi.fn(),
                broadcastGameMessage: vi.fn()
            };

            this.add = (game, minutesAgo) => {
                game.createdAt = new Date(Date.now() - minutesAgo * 60 * 1000);
                this.lobby.games[game.id] = game;

                return game;
            };

            this.quickJoin = (user, details = {}) => {
                const socket = { id: `${user.username}-socket`, user, joinChannel: vi.fn() };
                Lobby.prototype.onNewGame.call(this.lobby, socket, {
                    gameFormat: 'normal',
                    gameType: 'casual',
                    quickJoin: true,
                    ...details
                });

                return Object.values(this.lobby.games).find((game) => game.players[user.username]);
            };
        });

        it('should pick a game with a person over an older game hosted by a bot', function () {
            const botGame = this.add(openGame(bot('robo')), 10);
            const personGame = this.add(openGame(person('alice')), 1);

            expect(this.quickJoin(person('carol'))).toBe(personGame);
            expect(Object.keys(botGame.players)).toEqual(['robo']);
        });

        it('should join a game hosted by a bot when no person is waiting', function () {
            const botGame = this.add(openGame(bot('robo')), 10);

            expect(this.quickJoin(person('carol'))).toBe(botGame);
        });

        it('should start a new game rather than join a bot when bots are turned off', function () {
            const botGame = this.add(openGame(bot('robo')), 10);

            const game = this.quickJoin(person('carol'), { allowBots: false });

            expect(game).not.toBe(botGame);
            expect(Object.keys(game.players)).toEqual(['carol']);
            expect(game.allowBots).toBe(false);
        });

        it("should not match a bot to a game that doesn't allow bots", function () {
            const personGame = this.add(openGame(person('alice'), { allowBots: false }), 10);

            const game = this.quickJoin(bot('robo'));

            expect(game).not.toBe(personGame);
            expect(Object.keys(personGame.players)).toEqual(['alice']);
        });
    });

    describe('rematch', function () {
        for (const handler of ['onGameRematch', 'onGameRematchWithNewDecks']) {
            it(`should keep bots out of the rematch when the host turned them off (${handler})`, function () {
                const alice = person('alice');
                const game = openGame(alice, { allowBots: false });
                const lobby = {
                    games: { [game.id]: game },
                    socketsByName: {
                        alice: { id: 'alice-socket', user: alice, joinChannel: vi.fn() }
                    },
                    sendGameState: vi.fn(),
                    broadcastGameMessage: vi.fn()
                };

                Lobby.prototype[handler].call(lobby, { gameId: game.id, players: [] });

                const rematch = Object.values(lobby.games)[0];
                expect(rematch).not.toBe(game);
                expect(rematch.allowBots).toBe(false);
                expect(rematch.join('robo-socket', bot('robo'))).toBe(
                    'This game does not allow bot opponents'
                );
            });
        }
    });

    describe('when a game server reconnects', function () {
        it("should rebuild the lobby's copy of a game with its settings", function () {
            const alice = person('alice');
            const pending = openGame(alice, {
                allowBots: false,
                allowSpectators: true,
                gameTimeLimit: 30,
                hideDeckLists: true,
                muteSpectators: true,
                showHand: true,
                useGameTimeLimit: true
            });
            pending.join('bob-socket', person('bob'));
            const game = new Game(pending.getStartGameDetails(), { router: {}, cardData: [] });
            const lobby = {
                games: {},
                router: { workers: { node1: { identity: 'node1' } } },
                broadcastGameList: vi.fn()
            };

            Lobby.prototype.onNodeReconnected.call(lobby, 'node1', {
                [game.id]: game.getSummary(undefined, { fullData: true })
            });

            const rebuilt = lobby.games[game.id];
            expect(rebuilt.allowBots).toBe(false);
            expect(rebuilt.allowSpectators).toBe(true);
            expect(rebuilt.gameTimeLimit).toBe(30);
            expect(rebuilt.hideDeckLists).toBe(true);
            expect(rebuilt.muteSpectators).toBe(true);
            expect(rebuilt.showHand).toBe(true);
            expect(rebuilt.useGameTimeLimit).toBe(true);
        });
    });

    describe('marking an account as a bot', function () {
        beforeEach(function () {
            this.queryTran = vi.spyOn(db, 'queryTran').mockResolvedValue([]);
            this.gameUpdates = () =>
                this.queryTran.mock.calls.filter(([, sql]) => sql.startsWith('UPDATE "Games"'));
        });

        afterEach(function () {
            vi.restoreAllMocks();
        });

        it('should flag the games the account has already played', async function () {
            await new UserService({}).syncRoles({}, 7, { isBot: true });

            expect(this.gameUpdates().length).toBe(1);
            expect(this.gameUpdates()[0][2]).toEqual([7]);
        });

        it('should check those games again when the bot role is taken away', async function () {
            this.queryTran.mockResolvedValueOnce([{ Name: 'Bot' }]);

            await new UserService({}).syncRoles({}, 7, {});

            expect(this.gameUpdates().length).toBe(1);
        });

        it('should leave games alone when other roles change', async function () {
            await new UserService({}).syncRoles({}, 7, { isSupporter: true });

            expect(this.gameUpdates()).toEqual([]);
        });
    });

    describe('when a game starts', function () {
        beforeEach(function () {
            this.botAlerts = () =>
                this.game.messages
                    .map((message) => message.message.alert)
                    .filter((alert) => alert?.type === 'info')
                    .map((alert) => JSON.stringify(alert.message))
                    .filter((text) => text.includes('is an AI bot, not a person'));
        });

        it('should tell both players which player is a bot', function () {
            this.player2Object.role = 'bot';
            this.setupTest({ player1: { house: 'untamed' }, player2: {} });

            expect(this.botAlerts().length).toBe(1);
            expect(this.botAlerts()[0]).toContain('player2');
            expect(this.botAlerts()[0]).not.toContain('player1');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should not mention bots when neither player is one', function () {
            this.setupTest({ player1: { house: 'untamed' }, player2: {} });

            expect(this.botAlerts()).toEqual([]);
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('stats', function () {
        it('should not name bots as opponents, rivals or nemeses', function () {
            const row = (opponentId, won) => ({
                Day: '2026-10-12',
                Weekday: 1,
                Hour: 20,
                Seconds: 1200,
                GameType: 'casual',
                GameFormat: 'normal',
                WinReason: 'keys',
                Won: won,
                Turn: 6,
                Keys: 3,
                Stats: null,
                DeckUuid: 'deck-a',
                DeckId: 1,
                DeckName: 'Deck A',
                OpponentId: opponentId,
                OpponentKeys: 1
            });
            const users = new Map([
                [1, { name: 'alice', disabled: false, bot: false }],
                [2, { name: 'robo', disabled: false, bot: true }]
            ]);

            const summary = nameOpponents(
                summarise([row(2, false), row(2, false), row(1, true)]),
                users
            );

            expect(summary.games).toBe(3);
            expect(summary.opponents.map((opponent) => opponent.name)).toEqual(['alice']);
            expect(summary.rival.name).toBe('alice');
            expect(summary.nemesis).toBeNull();
        });

        it('should not name a bot as the opponent in the fastest win', function () {
            const users = new Map([[2, { name: 'robo', disabled: false, bot: true }]]);
            const summary = nameOpponents(
                summarise([
                    {
                        Day: '2026-10-12',
                        Weekday: 1,
                        Hour: 20,
                        Seconds: 600,
                        GameType: 'casual',
                        GameFormat: 'normal',
                        WinReason: 'keys',
                        Won: true,
                        Turn: 3,
                        Keys: 3,
                        Stats: null,
                        DeckUuid: 'deck-a',
                        DeckId: 1,
                        DeckName: 'Deck A',
                        OpponentId: 2,
                        OpponentKeys: 0
                    }
                ]),
                users
            );

            expect(summary.fastestWin.turns).toBe(3);
            expect(summary.fastestWin.opponent).toBeNull();
        });

        it('should check the players for bots when a game is saved', async function () {
            const queryTran = vi.spyOn(db, 'queryTran').mockResolvedValue([{ Id: 1 }]);
            vi.spyOn(db, 'transaction').mockImplementation((callback) => callback({}));

            await new GameService().create({
                gameId: 'g',
                players: [{ name: 'alice' }, { name: 'robo' }],
                startedAt: new Date('2026-07-01T23:30:00Z')
            });

            const [, sql, params] = queryTran.mock.calls[0];
            expect(sql).toContain('"HasBot"');
            expect(params[4]).toEqual(['alice', 'robo']);

            vi.restoreAllMocks();
        });
    });
});
