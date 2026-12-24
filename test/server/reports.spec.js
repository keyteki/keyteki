const GameChat = require('../../server/game/gamechat');
const Lobby = require('../../server/lobby');
const PendingGame = require('../../server/pendinggame');
const GameServer = require('../../server/gamenode/gameserver');
const Game = require('../../server/game/game');
const User = require('../../server/models/User');
const { canRename } = require('../../server/api/reports');
const {
    ReportErrors,
    chatReportTarget,
    parseReport,
    parseResolution,
    parseWarning,
    userReportTarget
} = require('../../server/reports');

const person = (username, blockList = []) =>
    new User({ username, blockList, permissions: {}, settings: {} });

describe('reports', function () {
    describe('parseReport', function () {
        it('reads a reason and trims the details', function () {
            expect(parseReport({ reason: 'harassment', details: '  calling me names  ' })).toEqual({
                report: { reason: 'harassment', details: 'calling me names' }
            });
        });

        it('stores no details when none are given', function () {
            expect(parseReport({ reason: 'spam', details: '   ' }).report.details).toBeNull();
            expect(parseReport({ reason: 'spam' }).report.details).toBeNull();
        });

        it('needs a known reason', function () {
            expect(parseReport({ reason: 'rude' }).error).toMatch(/reason/);
            expect(parseReport(undefined).error).toMatch(/reason/);
        });

        it('needs details when a player is reported for more than their name', function () {
            const error = 'Say what the player did, so a moderator can look into it';

            expect(parseReport({ source: 'user', reason: 'harassment', details: ' ' })).toEqual({
                error
            });
            expect(parseReport({ source: 'user', reason: 'username' }).error).toBeUndefined();
            expect(parseReport({ source: 'game', reason: 'harassment' }).error).toBeUndefined();
        });

        it('limits the details to 1000 characters', function () {
            expect(
                parseReport({ reason: 'other', details: 'x'.repeat(1000) }).report
            ).toBeDefined();
            expect(parseReport({ reason: 'other', details: 'x'.repeat(1001) }).error).toMatch(
                /1000/
            );
        });
    });

    describe('parseResolution', function () {
        it('reads a status and note', function () {
            expect(parseResolution({ status: 'actioned', note: ' Banned from chat ' })).toEqual({
                resolution: { status: 'actioned', note: 'Banned from chat' }
            });
        });

        it('needs a known status', function () {
            expect(parseResolution({ status: 'closed' }).error).toMatch(/status/);
        });
    });

    describe('parseWarning', function () {
        it('reads a term, a message and a note', function () {
            expect(
                parseWarning({ term: 'harassment', message: ' Keep it civil ', note: ' first ' })
            ).toEqual({ warning: { term: 'harassment', message: 'Keep it civil', note: 'first' } });
        });

        it('stores no message or note when none are given', function () {
            expect(parseWarning({ term: 'spam' })).toEqual({
                warning: { term: 'spam', message: null, note: null }
            });
        });

        it('needs a known term', function () {
            expect(parseWarning({ term: 'rudeness' }).error).toMatch(/term/);
            expect(parseWarning(undefined).error).toMatch(/term/);
        });

        it('limits how long the message is', function () {
            expect(parseWarning({ term: 'spam', message: 'x'.repeat(501) }).error).toMatch(/500/);
        });
    });

    describe('GameChat.getReportSnapshot', function () {
        beforeEach(function () {
            this.chat = new GameChat({});
            this.say = (name, text) => {
                this.chat.addChatMessage('{0} {1}', { name, user: {} }, text);
                return this.chat.messages[this.chat.messages.length - 1].id;
            };
        });

        it('includes the reported message and the chat before it, but not after', function () {
            this.say('alice', 'good luck');
            this.chat.addMessage('{0} plays a card', 'alice');
            const id = this.say('bob', 'you are terrible');
            this.say('alice', 'that was rude');

            const snapshot = this.chat.getReportSnapshot(id, 'alice');

            expect(snapshot.from).toBe('bob');
            expect(snapshot.messages).toEqual([
                expect.objectContaining({ from: 'alice', text: 'good luck', reported: false }),
                expect.objectContaining({
                    id,
                    from: 'bob',
                    text: 'you are terrible',
                    reported: true
                })
            ]);
        });

        it('keeps at most 20 messages before the reported one', function () {
            for (let i = 0; i < 25; i++) {
                this.say('alice', `message ${i}`);
            }
            const id = this.say('bob', 'reported');

            const snapshot = this.chat.getReportSnapshot(id, 'alice');

            expect(snapshot.messages.length).toBe(21);
            expect(snapshot.messages[0].text).toBe('message 5');
        });

        it('refuses a message that is not chat', function () {
            this.chat.addMessage('{0} plays a card', 'bob');

            expect(this.chat.getReportSnapshot(this.chat.messages[0].id, 'alice')).toBeUndefined();
        });

        it('refuses the reporter their own message', function () {
            const id = this.say('alice', 'hello');

            expect(this.chat.getReportSnapshot(id, 'alice')).toBeUndefined();
        });

        it('refuses an unknown message', function () {
            this.say('bob', 'hello');

            expect(this.chat.getReportSnapshot('nope', 'alice')).toBeUndefined();
        });
    });

    describe('targets', function () {
        it('names the sender of a chat message and the game', function () {
            const game = { id: 'game1', name: 'Friendly', gameChat: new GameChat({}) };
            game.gameChat.addChatMessage('{0} {1}', { name: 'bob', user: {} }, 'hi');
            const messageId = game.gameChat.messages[0].id;

            expect(chatReportTarget('game', game, messageId, 'alice')).toEqual({
                source: 'game',
                reference: messageId,
                reportedUsername: 'bob',
                gameId: 'game1',
                snapshot: {
                    gameName: 'Friendly',
                    messages: [expect.objectContaining({ text: 'hi' })]
                }
            });
            expect(chatReportTarget('game', game, 42, 'alice')).toBeUndefined();
        });

        it('reports a user by their name, whatever its case', function () {
            expect(userReportTarget('BadName', undefined)).toEqual({
                source: 'user',
                reference: 'badname',
                reportedUsername: 'BadName',
                gameId: undefined,
                snapshot: { username: 'BadName', gameName: undefined }
            });
            expect(userReportTarget('', undefined)).toBeUndefined();
            expect(userReportTarget({ username: 'x' }, undefined)).toBeUndefined();
        });

        describe('for a user in a game', function () {
            beforeEach(function () {
                const alice = person('alice');
                this.game = new PendingGame(alice, { name: 'Friendly', allowSpectators: true });
                this.game.newGame('a', alice, undefined, true);
                this.game.join('b', person('bob'));
            });

            it('includes the recent chat, marking what the reported user said', function () {
                this.game.chat('alice', 'please leave');
                this.game.chat('bob', 'no');

                const { snapshot } = userReportTarget('bob', this.game);

                expect(snapshot.role).toBe('player');
                expect(snapshot.messages).toEqual([
                    expect.objectContaining({
                        from: 'alice',
                        text: 'please leave',
                        reported: false
                    }),
                    expect.objectContaining({ from: 'bob', text: 'no', reported: true })
                ]);
            });

            it('keeps the last 50 messages', function () {
                for (let i = 0; i < 60; i++) {
                    this.game.chat('bob', `message ${i}`);
                }

                const { messages } = userReportTarget('bob', this.game).snapshot;

                expect(messages.length).toBe(50);
                expect(messages[0].text).toBe('message 10');
                expect(messages[49].text).toBe('message 59');
            });

            it('says when nobody has chatted', function () {
                expect(userReportTarget('bob', this.game).snapshot.messages).toEqual([]);
            });

            it('says when the reported user was watching', function () {
                this.game.watch('c', person('carol'));

                expect(userReportTarget('carol', this.game).snapshot.role).toBe('spectator');
            });

            it('leaves the chat out for a user who is not in the game', function () {
                expect(userReportTarget('dave', this.game).snapshot).toEqual({
                    username: 'dave',
                    gameName: 'Friendly'
                });
            });
        });
    });

    describe('Lobby.onReport', function () {
        beforeEach(function () {
            this.alice = person('alice');
            this.lobby = Object.assign(Object.create(Lobby.prototype), {
                games: {},
                findGameForUser: vi.fn(),
                messageService: {
                    getReportSnapshot: vi.fn().mockResolvedValue({
                        from: 'bob',
                        messages: [{ id: 7, from: 'bob', text: 'hi', reported: true }]
                    })
                },
                reportService: { createReport: vi.fn().mockResolvedValue({ id: '1' }) }
            });
            this.socket = { user: this.alice };
        });

        it('files a lobby message under its poster, taken from the server', async function () {
            const reply = vi.fn();

            await this.lobby.onReport(
                this.socket,
                { source: 'lobby', messageId: 7, reason: 'hate', username: 'carol' },
                reply
            );

            expect(this.lobby.messageService.getReportSnapshot).toHaveBeenCalledWith(7, 'alice');
            expect(this.lobby.reportService.createReport).toHaveBeenCalledWith({
                reporter: 'alice',
                source: 'lobby',
                reference: '7',
                reportedUsername: 'bob',
                snapshot: { messages: [{ id: 7, from: 'bob', text: 'hi', reported: true }] },
                reason: 'hate',
                details: null
            });
            expect(reply).toHaveBeenCalledWith({ success: true });
        });

        it('says when the message cannot be found', async function () {
            const reply = vi.fn();
            this.lobby.messageService.getReportSnapshot.mockResolvedValue(undefined);

            await this.lobby.onReport(
                this.socket,
                { source: 'lobby', messageId: 7, reason: 'hate' },
                reply
            );

            expect(this.lobby.reportService.createReport).not.toHaveBeenCalled();
            expect(reply).toHaveBeenCalledWith({ success: false, message: ReportErrors.notfound });
        });

        it('passes on why the report was refused', async function () {
            const reply = vi.fn();
            this.lobby.reportService.createReport.mockResolvedValue({ error: 'limit' });

            await this.lobby.onReport(
                this.socket,
                { source: 'user', username: 'bob', reason: 'username' },
                reply
            );

            expect(reply).toHaveBeenCalledWith({ success: false, message: ReportErrors.limit });
        });

        it('files a message from a game waiting to start', async function () {
            const reply = vi.fn();
            const game = new PendingGame(this.alice, { name: 'Friendly' });
            game.newGame('a', this.alice, undefined, true);
            game.join('b', person('bob'));
            game.chat('bob', 'hello');
            const message = game.gameChat.messages.find((m) => m.type === 'chat');
            this.lobby.findGameForUser.mockReturnValue(game);

            await this.lobby.onReport(
                this.socket,
                { source: 'pendinggame', messageId: message.id, reason: 'spam' },
                reply
            );

            expect(this.lobby.reportService.createReport).toHaveBeenCalledWith(
                expect.objectContaining({
                    source: 'pendinggame',
                    reportedUsername: 'bob',
                    gameId: game.id
                })
            );
            expect(reply).toHaveBeenCalledWith({ success: true });
        });

        it('only sends the chat with a reported player until the game starts', async function () {
            const game = new PendingGame(this.alice, { name: 'Friendly' });
            game.newGame('a', this.alice, undefined, true);
            game.join('b', person('bob'));
            game.chat('bob', 'hello');
            this.lobby.findGameForUser.mockReturnValue(game);
            const request = { source: 'user', username: 'bob', reason: 'spam', details: 'spam' };

            await this.lobby.onReport(this.socket, request, vi.fn());
            game.started = true;
            await this.lobby.onReport(this.socket, request, vi.fn());

            const [before, after] = this.lobby.reportService.createReport.mock.calls.map(
                ([report]) => report.snapshot
            );
            expect(before.messages).toEqual([expect.objectContaining({ text: 'hello' })]);
            expect(after).toEqual({ username: 'bob', gameName: 'Friendly', role: 'player' });
        });

        it('refuses a report without a reason', async function () {
            const reply = vi.fn();

            await this.lobby.onReport(this.socket, { source: 'user', username: 'bob' }, reply);

            expect(this.lobby.reportService.createReport).not.toHaveBeenCalled();
            expect(reply).toHaveBeenCalledWith({ success: false, message: expect.any(String) });
        });

        it('answers straight away when the lobby message cannot be looked up', async function () {
            const reply = vi.fn();
            this.lobby.messageService.getReportSnapshot.mockRejectedValue(new Error('db down'));

            await this.lobby.onReport(
                this.socket,
                { source: 'lobby', messageId: 7, reason: 'hate' },
                reply
            );

            expect(reply).toHaveBeenCalledWith({
                success: false,
                message: "The report couldn't be sent, try again later"
            });
            expect(this.lobby.reportService.createReport).not.toHaveBeenCalled();
        });
    });

    describe('chat bans', function () {
        it('stops a banned user chatting in the lobby', async function () {
            const lobby = { messageService: { addMessage: vi.fn() }, configService: {} };
            const socket = {
                user: new User({ username: 'bob', chatBanned: true }),
                send: vi.fn()
            };

            await Lobby.prototype.onLobbyChat.call(lobby, socket, 'hello');

            expect(lobby.messageService.addMessage).not.toHaveBeenCalled();
            expect(socket.send).toHaveBeenCalledWith('chatbanned');
        });

        it('drops chat from a banned player in a game waiting to start', function () {
            const bob = person('bob');
            const game = new PendingGame(bob, { name: 'Friendly' });
            game.newGame('b', bob, undefined, true);
            bob.chatBanned = true;

            game.chat('bob', 'hello');

            expect(game.gameChat.messages.some((m) => m.type === 'chat')).toBe(false);
        });

        it('tells a banned player in a game in progress that their chat was dropped', function () {
            const socket = { send: vi.fn() };
            const game = {
                playersAndSpectators: { bob: { user: { chatBanned: true }, socket } },
                isSpectator: () => false,
                manualMode: false,
                gameChat: { addChatMessage: vi.fn() }
            };

            Game.prototype.chat.call(game, 'bob', '/not a command');

            expect(game.gameChat.addChatMessage).not.toHaveBeenCalled();
            expect(socket.send).toHaveBeenCalledWith('chatbanned');
        });

        it('bans every copy of the user the lobby holds and tells the game nodes', function () {
            const inLobby = person('bob');
            const onSocket = person('bob');
            const game = new PendingGame(person('alice'), { name: 'Friendly' });
            const inGame = person('bob');
            game.newGame('b', inGame, undefined, true);
            const lobby = Object.assign(Object.create(Lobby.prototype), {
                users: { bob: inLobby },
                sockets: { s1: { user: onSocket } },
                games: { [game.id]: game },
                router: { setChatBanned: vi.fn() }
            });

            lobby.onChatBanChanged({ username: 'bob', chatBanned: true });

            expect([inLobby, onSocket, inGame].map((user) => user.chatBanned)).toEqual([
                true,
                true,
                true
            ]);
            expect(lobby.router.setChatBanned).toHaveBeenCalledWith('bob', true);
        });
    });

    describe('renames', function () {
        beforeEach(function () {
            this.blocker = person('alice', ['rudename', 'carol']);
            this.renamed = person('RudeName');
            this.game = new PendingGame(this.renamed, { name: 'Friendly' });
            this.game.newGame('r', this.renamed, undefined, true);
            this.socket = { user: this.renamed, send: vi.fn(), disconnect: vi.fn() };
            this.lobby = Object.assign(Object.create(Lobby.prototype), {
                users: { alice: this.blocker, RudeName: this.renamed },
                sockets: {
                    s1: this.socket,
                    s2: { user: this.blocker, send: vi.fn(), disconnect: vi.fn() }
                },
                games: { [this.game.id]: this.game },
                broadcastGameMessage: vi.fn(),
                sendGameState: vi.fn(),
                router: { closeGame: vi.fn(), removeSpectator: vi.fn() }
            });
            this.watch = () => {
                this.game.leave('RudeName');
                this.game.newGame('r', this.blocker, undefined, true);
                this.game.addSpectator('s1', this.renamed);
            };
        });

        it('keeps players blocked under their new name', function () {
            this.lobby.onUserRenamed({
                oldUsername: 'RudeName',
                newUsername: 'Nicer',
                forced: false
            });

            expect(this.blocker.blockList).toEqual(['nicer', 'carol']);
            expect(this.lobby.sockets.s2.send).toHaveBeenCalledWith('blockedplayerrenamed', {
                from: 'rudename',
                to: 'nicer'
            });
            expect(this.socket.send).not.toHaveBeenCalledWith(
                'blockedplayerrenamed',
                expect.anything()
            );
            expect(this.socket.disconnect).not.toHaveBeenCalled();
        });

        it('signs out a player a moderator renamed and closes their game', function () {
            this.lobby.onUserRenamed({
                oldUsername: 'RudeName',
                newUsername: 'player-1',
                forced: true
            });

            expect(this.socket.send).toHaveBeenCalledWith('renamed', 'player-1');
            expect(this.socket.disconnect).toHaveBeenCalled();
            expect(this.lobby.sockets.s2.disconnect).not.toHaveBeenCalled();
            expect(this.lobby.games[this.game.id]).toBeUndefined();
        });

        it('moves the live session of a player who renamed themselves to the new name', async function () {
            const nicer = person('Nicer');
            nicer.userData.id = 5;
            this.renamed.userData.id = 5;
            this.lobby.socketsByName = { RudeName: this.socket };
            this.lobby.userService = { getUserById: vi.fn().mockResolvedValue(nicer) };
            this.lobby.broadcastUserMessage = vi.fn();

            this.lobby.onUserRenamed({
                oldUsername: 'RudeName',
                newUsername: 'Nicer',
                forced: false
            });
            await vi.waitFor(() => expect(this.socket.user).toBe(nicer));

            expect(this.lobby.users).toEqual({ alice: this.blocker, Nicer: nicer });
            expect(this.lobby.socketsByName).toEqual({ Nicer: this.socket });
            expect(this.lobby.broadcastUserMessage).toHaveBeenCalledWith(this.renamed, 'userleft');
            expect(this.lobby.broadcastUserMessage).toHaveBeenCalledWith(nicer, 'newuser');
            expect(this.socket.disconnect).not.toHaveBeenCalled();
        });

        it('only removes a renamed spectator from a game that has not started', function () {
            this.watch();

            this.lobby.onUserRenamed({ oldUsername: 'RudeName', newUsername: 'p', forced: true });

            expect(this.game.spectators.RudeName).toBeUndefined();
            expect(this.game.players.alice).toBeDefined();
            expect(this.lobby.games[this.game.id]).toBe(this.game);
        });

        it('only removes a renamed spectator from a game in progress', function () {
            this.watch();
            this.game.started = true;

            this.lobby.onUserRenamed({ oldUsername: 'RudeName', newUsername: 'p', forced: true });

            expect(this.lobby.router.removeSpectator).toHaveBeenCalledWith(this.game, 'RudeName');
            expect(this.lobby.router.closeGame).not.toHaveBeenCalled();
        });

        it('closes a game in progress when a player in it is renamed', function () {
            this.game.started = true;

            this.lobby.onUserRenamed({ oldUsername: 'RudeName', newUsername: 'p', forced: true });

            expect(this.lobby.router.closeGame).toHaveBeenCalledWith(this.game);
            expect(this.lobby.router.removeSpectator).not.toHaveBeenCalled();
        });
    });

    describe('syncChatBans', function () {
        it('tells a reconnected node about bans that changed while it was away', async function () {
            const lobby = Object.assign(Object.create(Lobby.prototype), {
                userService: {
                    getChatBans: vi.fn().mockResolvedValue(
                        new Map([
                            [1, true],
                            [2, false],
                            [3, false]
                        ])
                    )
                },
                router: { setChatBanned: vi.fn() }
            });

            await lobby.syncChatBans('node1', [
                {
                    players: {
                        bob: { name: 'bob', user: { id: 1, chatBanned: false } },
                        carol: { name: 'carol', user: { id: 2, chatBanned: true } }
                    },
                    spectators: { dan: { name: 'dan', user: { id: 3, chatBanned: false } } }
                }
            ]);

            expect(lobby.router.setChatBanned.mock.calls).toEqual([
                ['bob', true, 'node1'],
                ['carol', false, 'node1']
            ]);
        });
    });

    describe('canRename', function () {
        const moderator = { permissions: { canModerateChat: true } };
        const userManager = { permissions: { canManageUsers: true } };
        const admin = { permissions: { isAdmin: true } };

        it('lets a chat moderator rename players but not staff', function () {
            expect(canRename(moderator, { permissions: { isSupporter: true } })).toBe(true);
            expect(canRename(moderator, { permissions: { canVerifyDecks: true } })).toBe(false);
            expect(canRename(moderator, { permissions: { isAdmin: true } })).toBe(false);
        });

        it('lets a user manager rename staff, but only an admin rename an admin', function () {
            expect(canRename(userManager, { permissions: { canModerateChat: true } })).toBe(true);
            expect(canRename(userManager, { permissions: { isAdmin: true } })).toBe(false);
            expect(canRename(admin, { permissions: { isAdmin: true } })).toBe(true);
        });
    });

    describe('blocking', function () {
        it("takes the blocker's game off the blocked player's list too", function () {
            const alice = person('alice');
            const bob = person('bob');
            const game = new PendingGame(alice, { name: 'Friendly' });
            game.newGame('a', alice, undefined, true);
            const aliceSocket = { send: vi.fn() };
            const bobSocket = { send: vi.fn() };
            const lobby = Object.assign(Object.create(Lobby.prototype), {
                users: { alice, bob },
                socketsByName: { alice: aliceSocket, bob: bobSocket },
                games: { [game.id]: game }
            });

            lobby.onBlocklistChanged({ username: 'alice', blockList: ['bob'] });

            expect(bobSocket.send).toHaveBeenCalledWith('removegame', [game.getSummary()]);
            expect(aliceSocket.send).toHaveBeenCalledWith('userleft', bob.getShortSummary());
        });

        it('stops a user joining a game whose owner they blocked', function () {
            const owner = person('owner');
            const game = new PendingGame(owner, { name: 'Friendly' });
            game.newGame('o', owner, undefined, true);

            expect(game.join('b', person('blocker', ['owner']))).toBe('Cannot join game');
        });

        it('stops someone watching who a player other than the owner has blocked', function () {
            const owner = person('owner');
            const game = new PendingGame(owner, { name: 'Friendly', allowSpectators: true });
            game.newGame('o', owner, undefined, true);
            game.join('p', person('player', ['watcher']));

            expect(game.watch('w', person('watcher'))).toBe('Cannot join game');
            expect(game.watch('x', person('someone'))).toBeUndefined();
        });

        it('hides a game from someone who blocked a player in it', function () {
            const owner = person('owner');
            const game = new PendingGame(owner, { name: 'Friendly' });
            game.newGame('o', owner, undefined, true);
            game.join('p', person('player'));

            expect(game.isVisibleFor(person('blocker', ['player']))).toBe(false);
            expect(game.isVisibleFor(person('someone'))).toBe(true);
        });
    });

    describe('GameServer reports', function () {
        beforeEach(function () {
            vi.useFakeTimers();
            const game = { id: 'game1', name: 'Friendly', gameChat: new GameChat({}) };
            game.playersAndSpectators = { alice: {}, bob: {} };
            game.gameChat.addChatMessage('{0} {1}', { name: 'bob', user: {} }, 'hi');
            this.messageId = game.gameChat.messages[0].id;
            this.server = Object.assign(Object.create(GameServer.prototype), {
                pendingReports: new Map(),
                findGameForUser: () => game,
                gameSocket: { send: vi.fn() }
            });
            this.socket = { user: { username: 'alice' } };
        });

        afterEach(function () {
            vi.useRealTimers();
        });

        it('sends the report to the lobby and answers with what the lobby says', function () {
            const reply = vi.fn();

            this.server.onReport(
                this.socket,
                { source: 'game', messageId: this.messageId, reason: 'threats' },
                reply
            );

            const [command, arg] = this.server.gameSocket.send.mock.calls[0];
            expect(command).toBe('REPORT');
            expect(arg).toEqual(
                expect.objectContaining({
                    reporter: 'alice',
                    report: { reason: 'threats', details: null },
                    target: expect.objectContaining({ source: 'game', reportedUsername: 'bob' })
                })
            );
            expect(reply).not.toHaveBeenCalled();

            this.server.onReportResult({ requestId: arg.requestId, success: true });

            expect(reply).toHaveBeenCalledWith({ success: true });
            expect(this.server.pendingReports.size).toBe(0);
        });

        it('sends the game chat with a reported player', function () {
            this.server.onReport(
                this.socket,
                { source: 'user', username: 'bob', reason: 'harassment', details: 'rude' },
                vi.fn()
            );

            const { target } = this.server.gameSocket.send.mock.calls[0][1];
            expect(target.snapshot.messages).toEqual([
                expect.objectContaining({ from: 'bob', text: 'hi', reported: true })
            ]);
        });

        it('only reports users who are in the game', function () {
            const reply = vi.fn();

            this.server.onReport(
                this.socket,
                { source: 'user', username: 'carol', reason: 'username' },
                reply
            );

            expect(this.server.gameSocket.send).not.toHaveBeenCalled();
            expect(reply).toHaveBeenCalledWith({ success: false, message: ReportErrors.notfound });
        });

        it('gives up if the lobby does not answer', function () {
            const reply = vi.fn();

            this.server.onReport(
                this.socket,
                { source: 'user', username: 'bob', reason: 'username' },
                reply
            );
            vi.advanceTimersByTime(15 * 1000);

            expect(reply).toHaveBeenCalledWith({ success: false, message: ReportErrors.failed });
            expect(this.server.pendingReports.size).toBe(0);
        });
    });

    describe('GameServer.onRemoveSpectator', function () {
        beforeEach(function () {
            this.spectatorSocket = { disconnect: vi.fn() };
            this.playerSocket = { disconnect: vi.fn() };
            this.game = {
                playersAndSpectators: {
                    alice: { socket: this.playerSocket },
                    mallory: { socket: this.spectatorSocket, spectator: true }
                },
                isSpectator: (player) => !!player.spectator
            };
            this.server = Object.assign(Object.create(GameServer.prototype), {
                games: { game1: this.game },
                onLeaveGame: vi.fn()
            });
        });

        it('takes the spectator out of the game and disconnects them', function () {
            this.server.onRemoveSpectator('game1', 'mallory');

            expect(this.server.onLeaveGame).toHaveBeenCalledWith(this.spectatorSocket);
            expect(this.spectatorSocket.disconnect).toHaveBeenCalled();
        });

        it('leaves players in the game alone', function () {
            this.server.onRemoveSpectator('game1', 'alice');

            expect(this.server.onLeaveGame).not.toHaveBeenCalled();
            expect(this.playerSocket.disconnect).not.toHaveBeenCalled();
        });
    });
});
