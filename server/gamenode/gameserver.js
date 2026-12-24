const { randomUUID } = require('node:crypto');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const Sentry = require('@sentry/node');
const http = require('http');
const https = require('https');
const fs = require('fs');
const { URL } = require('url');
const jsondiffpatch = require('jsondiffpatch').create({
    objectHash: (obj, index) => {
        return obj.uuid || obj.name || obj.id || obj._id || '$$index:' + index;
    }
});

const { detectBinary } = require('../util');

const appendDelta = (start, items) => ({
    _t: 'a',
    ...Object.fromEntries(items.map((item, index) => [start + index, [item]]))
});
const logger = require('../log');
const resyncEvery = 1000;
const disconnectAnnouncedAfter = 10 * 1000;
// Wide enough for every socket to time out, as a silent drop is only noticed at the next missed ping
const outageWindow = 45 * 1000;
const outageMinDrops = 4;
const outageShare = 0.3;
const GameSocket = require('./gamesocket');
const Game = require('../game/game');
const GameCommands = require('../game/GameCommands');
const Socket = require('../socket');
const ConfigService = require('../services/ConfigService');
const HealthServer = require('./healthserver.js');
const { checkSecrets } = require('../configCheck');
const { ReportErrors, chatReportTarget, parseReport, userReportTarget } = require('../reports');

const reportReplyTimeout = 15 * 1000;

class GameServer {
    constructor() {
        this.configService = new ConfigService();
        checkSecrets(this.configService, ['secret']);
        const sentryDsn = this.configService.getValue('sentryDsn');

        if (sentryDsn) {
            Sentry.init({
                dsn: sentryDsn,
                release: process.env.VERSION || 'Local build',
                // Sentry 11 collects request bodies, cookies and user details unless told not to
                dataCollection: {
                    userInfo: false,
                    cookies: false,
                    httpBodies: [],
                    urlQueryParams: false
                }
            });
        }

        this.games = {};
        this.handledMessages = new WeakMap();
        this.recentDrops = new Map();
        this.lastOutageAt = 0;
        this.pendingReports = new Map();
        this.protocol = 'https';

        let privateKey;
        let certificate;
        try {
            privateKey = fs
                .readFileSync(this.configService.getValueForSection('gameNode', 'keyPath'))
                .toString();
            certificate = fs
                .readFileSync(this.configService.getValueForSection('gameNode', 'certPath'))
                .toString();
        } catch (e) {
            this.protocol = 'http';
        }

        this.host =
            process.env.HOST ||
            this.configService.getValueForSection('gameNode', 'host') ||
            undefined;

        this.gameSocket = new GameSocket(
            this.configService,
            this.host,
            this.protocol,
            process.env.VERSION || 'Local build'
        );
        this.gameSocket.on('onStartGame', this.onStartGame.bind(this));
        this.gameSocket.on('onSpectator', this.onSpectator.bind(this));
        this.gameSocket.on('onGameSync', this.onGameSync.bind(this));
        this.gameSocket.on('onFailedConnect', this.onFailedConnect.bind(this));
        this.gameSocket.on('onCloseGame', this.onCloseGame.bind(this));
        this.gameSocket.on('onCardData', this.onCardData.bind(this));
        this.gameSocket.on('onChatBan', this.onChatBan.bind(this));
        this.gameSocket.on('onRemoveSpectator', this.onRemoveSpectator.bind(this));
        this.gameSocket.on('onReportResult', this.onReportResult.bind(this));

        let server = undefined;

        if (!privateKey || !certificate) {
            server = http.createServer();
        } else {
            server = https.createServer({ key: privateKey, cert: certificate });
        }

        const socketioPort = this.configService.getValueForSection('gameNode', 'socketioPort');

        server.listen(process.env.PORT || socketioPort, '0.0.0.0');

        const options = {
            perMessageDeflate: false,
            pingTimeout: 15000
        };

        const nodeIdentity =
            process.env.SERVER || this.configService.getValueForSection('gameNode', 'name');
        if (nodeIdentity) {
            options.path = '/' + nodeIdentity + '/socket.io';
        }

        const corsOrigin = this.configService.getValueForSection('gameNode', 'origin');
        if (corsOrigin) {
            options.cors = { origin: corsOrigin, credentials: true };
        } else if (this.configService.getValue('env') !== 'production') {
            // In local/dev environments the lobby and game node commonly run on different ports.
            // Allow localhost/127.0.0.1 origins so Socket.IO polling responses include CORS headers.
            options.cors = {
                origin: (origin, callback) => {
                    if (!origin) {
                        callback(null, true);
                        return;
                    }

                    try {
                        const parsedOrigin = new URL(origin);
                        const host = parsedOrigin.hostname.toLowerCase();
                        const isLocalHost = host === 'localhost' || host === '127.0.0.1';

                        callback(null, isLocalHost);
                    } catch (err) {
                        callback(null, false);
                    }
                },
                credentials: true
            };
        }

        logger.info(
            `Listening on 0.0.0.0:${process.env.PORT || socketioPort}/${
                process.env.SERVER || nodeIdentity
            }/socket.io`
        );

        this.io = new Server(server, options);
        this.io.use(this.handshake.bind(this));

        this.io.on('connection', this.onConnection.bind(this));

        setInterval(() => this.clearStaleAndFinishedGames(), 30 * 1000);

        this.healthServer = new HealthServer(this);
        this.healthServer.start();

        if (process.env.SCENARIO) {
            require('../devtools/scenario/host.js').install(this, process.env.SCENARIO);
        }
    }

    debugDump() {
        const games = Object.values(this.games).map((game) => {
            const players = Object.values(game.playersAndSpectators).map((player) => {
                return {
                    name: player.name,
                    left: player.left,
                    disconnected: !!player.disconnectedAt,
                    id: player.id,
                    spectator: game.isSpectator(player)
                };
            });

            return {
                name: game.name,
                players: players,
                id: game.id,
                started: game.started,
                startedAt: game.startedAt
            };
        });

        return {
            games: games,
            gameCount: Object.values(this.games).length
        };
    }

    /**
     * @param {import("../game/game")} game
     * @param {Error} e
     */
    handleError(game, e) {
        if (game.errorHandling) {
            logger.error('Error during error handling, suppressing to avoid loop:', e);
            return;
        }

        game.errorHandling = true;

        try {
            logger.error(e);

            const debugData = /** @type {Record<string, any>} */ ({});

            try {
                const gameState = game.getState();

                if (e.message.includes('Maximum call stack')) {
                    debugData.badSerializaton = detectBinary(gameState);
                } else {
                    debugData.game = gameState;
                    debugData.game.players = undefined;

                    debugData.messages = game.getPlainTextLog();
                    debugData.game.messages = undefined;

                    for (const player of game.getPlayers()) {
                        debugData[player.name] = player.getState(player);
                    }
                }
            } catch (diagnosticError) {
                logger.error('Failed to collect diagnostic data:', diagnosticError);
            }

            Sentry.withScope((scope) => {
                scope.setExtra('extra', debugData);
                Sentry.captureException(e);
            });

            try {
                if (game) {
                    game.addMessage(
                        'A Server error has occurred processing your game state, apologies.  Your game may now be in an inconsistent state, or you may be able to continue.  The error has been logged.'
                    );
                }
            } catch (messageError) {
                logger.error('Failed to add error message to game:', messageError);
            }
        } finally {
            game.errorHandling = false;
        }
    }

    /**
     * @param {import("../game/game")} game
     */
    closeGame(game, reason) {
        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (player.socket) {
                player.socket.tIsClosing = true;
                player.socket.disconnect();
            }
        }

        this.removeGame(game, reason);
    }

    /**
     * @param {import("../game/game")} game
     * @param {string} reason
     */
    removeGame(game, reason) {
        const players = game.getPlayers().map((player) => {
            if (player.left) {
                return `${player.name} left`;
            }

            return player.disconnectedAt
                ? `${player.name} away ${Math.round((Date.now() - player.disconnectedAt.getTime()) / 1000)}s`
                : `${player.name} connected`;
        });
        logger.info(
            `closing game ${game.id} (${reason}), ${game.finishedAt ? 'finished' : 'unfinished'}: ${players.join(', ')}`
        );

        delete this.games[game.id];
        this.gameSocket.send('GAMECLOSED', { game: game.id });
    }

    clearStaleAndFinishedGames() {
        const timeout = 20 * 60 * 1000;

        const staleGames = Object.values(this.games).filter(
            (game) => game.finishedAt && Date.now() - game.finishedAt > timeout
        );
        for (const game of staleGames) {
            this.closeGame(game, 'finished and idle');
        }

        const emptyGames = Object.values(this.games).filter((game) => game.isEmpty());
        for (const game of emptyGames) {
            this.closeGame(game, 'empty');
        }

        // Check for player inactivity in active games. Piggybacks on the
        // existing 30s sweep to set the forcePassAvailable flag.
        for (const game of Object.values(this.games)) {
            if (game.finishedAt) {
                continue;
            }
            const inactive = game.checkInactivity();
            const abandoned = game.checkAbandonment();
            // Not continued, as that restarts the prompt's clock and loses the time already spent on it
            if (inactive || abandoned) {
                this.runAndCatchErrors(game, () => this.sendGameState(game));
            }
        }
    }

    /**
     * @param {import("../game/game")} game
     * @param {{ (): void }} func
     */
    runAndCatchErrors(game, func) {
        try {
            func();
        } catch (e) {
            this.handleError(game, e);

            try {
                this.sendGameState(game);
            } catch (sendError) {
                logger.error('Failed to send game state after error:', sendError);
            }
        }
    }

    /**
     * @param {string} username
     */
    findGameForUser(username) {
        return Object.values(this.games).find((game) => {
            const player = game.playersAndSpectators[username];

            if (!player || player.left) {
                return false;
            }

            return true;
        });
    }

    /**
     * @param {import("../game/game")} game
     */
    sendGameState(game, onlyTo) {
        const messages = game.gameChat.messages;

        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (
                player.left ||
                player.disconnectedAt ||
                !player.socket ||
                (onlyTo && player.name !== onlyTo)
            ) {
                continue;
            }

            const state = jsondiffpatch.clone({
                ...game.getState(player.name),
                messages: undefined,
                handledMessages: this.handledMessages.get(player.socket) ?? 0
            });
            const sent = game.jsonForUsers[player.name];

            if (sent && sent.messages === messages && messages.length >= sent.messageCount) {
                const delta = jsondiffpatch.diff(sent.state, state) || {};
                if (messages.length > sent.messageCount) {
                    delta.messages = appendDelta(
                        sent.messageCount,
                        jsondiffpatch.clone(messages.slice(sent.messageCount))
                    );
                }

                if (Object.keys(delta).length > 0) {
                    player.socket.send('gamestatediff', delta);
                }
            } else {
                player.socket.send('gamestate', { ...state, messages });
            }

            game.jsonForUsers[player.name] = { state, messages, messageCount: messages.length };
        }
    }

    /**
     * @param {import("socket.io").Socket} socket
     * @param {(err?: Error) => void} next
     */
    // Refused here rather than disconnected after, so the client sees an error it can retry with a new token
    handshake(socket, next) {
        const token = socket.handshake.auth?.token || socket.handshake.query?.token;
        if (!token || token === 'undefined') {
            next(new Error('unauthorized'));
            return;
        }

        jwt.verify(token, this.configService.getValue('secret'), (err, user) => {
            if (err) {
                next(new Error('unauthorized'));
                return;
            }

            socket.request.user = user;
            next();
        });
    }

    /**
     * @param {import("../game/game")} game
     * @param {string} reason
     * @param {import("../game/player")} winner
     */
    gameWon(game, reason, winner) {
        this.gameSocket.send('GAMEWIN', {
            game: game.getSaveState(),
            winner: winner.name,
            reason: reason
        });
    }

    /**
     * @param {import("../game/game")} game
     */
    rematch(game) {
        this.gameSocket.send('REMATCH', { game: game.getSaveState() });

        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (player.left || player.disconnectedAt || !player.socket) {
                continue;
            }

            player.socket.send('cleargamestate');
            player.socket.leaveChannel(game.id);
            player.left = true; // So they don't get game state sent after the /rematch command is issued
        }

        delete this.games[game.id];
    }

    /**
     * @param {import("../game/game")} game
     */
    rematchWithNewDecks(game) {
        this.gameSocket.send('REMATCHWITHNEWDECKS', { game: game.getSaveState() });

        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (player.left || player.disconnectedAt || !player.socket) {
                continue;
            }

            player.socket.send('cleargamestate');
            player.socket.leaveChannel(game.id);
            player.left = true;
        }

        delete this.games[game.id];
    }

    /**
     * @param {import("../pendinggame")} pendingGame
     */
    onStartGame(pendingGame) {
        const game = new Game(pendingGame, { router: this, cardData: this.cardData });

        game.on('onTimeExpired', () => {
            this.sendGameState(game);
        });
        this.games[pendingGame.id] = game;

        game.started = true;
        for (const player of Object.values(pendingGame.players)) {
            let playerName = player.name;
            game.setWins(playerName, player.wins);

            if (
                (pendingGame.gameFormat === 'reversal' || pendingGame.swap) &&
                !(pendingGame.gameFormat === 'reversal' && pendingGame.swap)
            ) {
                const otherPlayer = game.getOtherPlayer(player);
                if (otherPlayer) {
                    playerName = otherPlayer.name;
                }
            }

            game.selectDeck(playerName, player.deck);
        }

        game.initialise();
        if (pendingGame.rematch) {
            game.addAlert('info', 'The rematch is ready');
        }
    }

    /**
     * @param {import("../pendinggame")} pendingGame
     * @param {any} user
     */
    onSpectator(pendingGame, user) {
        const game = this.games[pendingGame.gameId];
        if (!game) {
            return;
        }

        game.watch('TBA', user);

        this.sendGameState(game);
    }

    onGameSync(callback) {
        const gameSummaries = Object.values(this.games).map((game) => {
            const retGame = game.getSummary(undefined, { fullData: true });
            retGame.password = game.password;

            return retGame;
        });

        logger.info(`syncing ${gameSummaries.length} games`);

        callback(gameSummaries);
    }

    /**
     * @param {string} gameId
     * @param {string} username
     */
    onFailedConnect(gameId, username) {
        const game = this.findGameForUser(username);
        if (!game || game.id !== gameId) {
            return;
        }

        game.failedConnect(username);

        if (game.isEmpty()) {
            this.removeGame(game, 'empty after a failed connection');
        }

        this.sendGameState(game);
    }

    /**
     * @param {string} gameId
     */
    onCloseGame(gameId) {
        const game = this.games[gameId];
        if (!game) {
            return;
        }

        for (const player of Object.values(game.getPlayersAndSpectators())) {
            player.socket?.send('cleargamestate');
            player.socket?.leaveChannel(game.id);
        }

        this.removeGame(game, 'closed by the lobby');
    }

    onCardData(cardData) {
        this.cardData = cardData;
    }

    onConnection(ioSocket) {
        if (!ioSocket.request.user) {
            logger.info('socket connected with no user, disconnecting');
            ioSocket.disconnect();

            return;
        }

        const game = this.findGameForUser(ioSocket.request.user.username);
        if (!game) {
            logger.info(`No game for ${ioSocket.request.user.username} disconnecting`);
            ioSocket.emit('cleargamestate');
            ioSocket.disconnect();
            return;
        }

        const socket = new Socket(ioSocket, { configService: this.configService });

        const player = game.playersAndSpectators[socket.user.username];
        if (!player) {
            return;
        }

        const firstConnection = !player.connectionSucceeded;
        player.lobbyId = player.id;
        player.id = socket.id;
        player.connectionSucceeded = true;

        if (player.disconnectedAt) {
            logger.info(`user '${socket.user.username} reconnected to game`);
            game.reconnect(socket, player.name);
        }

        socket.joinChannel(game.id);

        player.socket = socket;
        game.jsonForUsers[player.name] = undefined;

        if (!game.isSpectator(player) && firstConnection) {
            game.addAlert('info', '{0} has connected to the game server', player);
        } else if (game.isSpectator(player) && player.disconnectedAt) {
            game.addAlert('info', '{0} reconnected to the game as a spectator', player);
        }

        this.sendGameState(game);

        socket.registerEvent('game', this.onGameMessage.bind(this));
        socket.registerEvent('resync', this.onResync.bind(this));
        socket.registerEvent('report', this.onReport.bind(this));
        socket.registerEvent('typing', this.onTyping.bind(this));
        ioSocket.on('clock', (reply) => typeof reply === 'function' && reply(Date.now()));
        socket.on('disconnect', this.onSocketDisconnected.bind(this));
    }

    onSocketDisconnected(socket, reason) {
        clearTimeout(socket.resyncTimer);
        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        logger.info(`user '${socket.user.username}' disconnected from a game: ${reason}`);

        const player = game.playersAndSpectators[socket.user.username];
        if (player.id !== socket.id) {
            return;
        }

        const isSpectator = player && player.isSpectator();

        game.disconnect(socket.user.username);

        if (!isSpectator) {
            if (!socket.tIsClosing) {
                this.noteDrop(socket.user.username);
            }

            const since = player.disconnectedAt;
            setTimeout(() => {
                if (
                    this.games[game.id] === game &&
                    game.announceDisconnect(socket.user.username, since)
                ) {
                    this.sendGameState(game);
                }
            }, disconnectAnnouncedAfter);
        }

        if (!socket.tIsClosing) {
            if (game.isEmpty()) {
                this.removeGame(game, 'empty after a disconnect');
            } else if (isSpectator) {
                this.gameSocket.send('PLAYERLEFT', {
                    gameId: game.id,
                    game: game.getSaveState(),
                    player: socket.user.username,
                    spectator: true
                });
            }
        }

        this.sendGameState(game);
    }

    // Many players dropping together points to a fault here rather than with them, so no one may claim a win for it
    noteDrop(username, now = Date.now()) {
        for (const [name, at] of this.recentDrops) {
            if (now - at >= outageWindow) {
                this.recentDrops.delete(name);
            }
        }
        this.recentDrops.set(username, now);

        const connected = Object.values(this.games)
            .flatMap((game) => game.getPlayers())
            .filter((player) => player.socket && !player.left).length;
        const dropped = this.recentDrops.size;
        if (dropped >= outageMinDrops && dropped >= outageShare * (connected + dropped)) {
            if (now - this.lastOutageAt >= outageWindow) {
                logger.info(
                    `${dropped} players dropped within ${outageWindow / 1000}s, treating it as an outage`
                );
            }
            this.lastOutageAt = now;
        }
    }

    onReport(socket, request, ack) {
        const reply = typeof ack === 'function' ? ack : () => {};
        const { report, error } = parseReport(request);
        if (error) {
            reply({ success: false, message: error });
            return;
        }

        const username = socket.user.username;
        const game = this.findGameForUser(username);
        let target;
        if (game && request.source === 'game') {
            target = chatReportTarget('game', game, request.messageId, username);
        } else if (
            game &&
            request.source === 'user' &&
            game.playersAndSpectators[request.username]
        ) {
            target = userReportTarget(request.username, game);
        }

        if (!target) {
            reply({ success: false, message: ReportErrors.notfound });
            return;
        }

        const requestId = randomUUID();
        const timer = setTimeout(() => {
            this.pendingReports.delete(requestId);
            reply({ success: false, message: ReportErrors.failed });
        }, reportReplyTimeout);
        this.pendingReports.set(requestId, { reply, timer });

        this.gameSocket.send('REPORT', {
            requestId,
            reporter: username,
            reporterId: socket.user.id,
            target,
            report
        });
    }

    onReportResult({ requestId, ...result }) {
        const pending = this.pendingReports.get(requestId);
        if (!pending) {
            return;
        }

        clearTimeout(pending.timer);
        this.pendingReports.delete(requestId);
        pending.reply(result);
    }

    onRemoveSpectator(gameId, username) {
        const game = this.games[gameId];
        const spectator = game?.playersAndSpectators[username];
        if (!spectator?.socket || !game.isSpectator(spectator)) {
            return;
        }

        this.onLeaveGame(spectator.socket);
        spectator.socket.disconnect();
    }

    onChatBan(username, chatBanned) {
        for (const game of Object.values(this.games)) {
            const player = game.playersAndSpectators[username];
            if (player) {
                player.user.chatBanned = chatBanned;
            }
        }
    }

    onTyping(socket) {
        const game = this.findGameForUser(socket.user.username);
        const typist = game?.playersAndSpectators[socket.user.username];
        if (!typist || (game.isSpectator(typist) && game.muteSpectators)) {
            return;
        }

        const now = Date.now();
        if (now - (typist.typingSentAt ?? 0) < 1000) {
            return;
        }
        typist.typingSentAt = now;

        for (const other of Object.values(game.getPlayersAndSpectators())) {
            if (other !== typist && other.socket && !other.left && !other.disconnectedAt) {
                other.socket.send('typing', typist.name);
            }
        }
    }

    // A full state is costly to build, so a socket gets one a second at most, the rest put off rather than lost
    onResync(socket) {
        if (socket.resyncTimer) {
            return;
        }

        const wait = Math.max(0, (socket.resyncedAt ?? 0) + resyncEvery - Date.now());
        socket.resyncTimer = setTimeout(() => {
            socket.resyncTimer = undefined;
            socket.resyncedAt = Date.now();
            const game = this.findGameForUser(socket.user.username);
            if (!game) {
                return;
            }

            game.jsonForUsers[socket.user.username] = undefined;
            this.sendGameState(game, socket.user.username);
        }, wait);
    }

    onLeaveGame(socket) {
        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        const player = game.playersAndSpectators[socket.user.username];
        const isSpectator = player.isSpectator();

        game.leave(socket.user.username);

        this.gameSocket.send('PLAYERLEFT', {
            gameId: game.id,
            game: game.getSaveState(),
            player: socket.user.username,
            spectator: isSpectator
        });

        socket.send('cleargamestate');
        socket.leaveChannel(game.id);

        if (game.isEmpty()) {
            this.removeGame(game, 'everyone left');
            this.sendGameState(game);
        } else {
            // Re-run the pipeline so any prompts currently waiting on the
            // departing player (e.g. the post-game rematch prompt) can
            // recompute their buttons / completion based on the new
            // `player.left` state. Without this, the remaining player keeps
            // seeing stale buttons until the next game action.
            this.runAndCatchErrors(game, () => {
                game.continue();
                this.sendGameState(game);
            });
        }
    }

    onGameMessage(socket, command, ...args) {
        // Counted even when dropped, as the client counts every message it sends
        this.handledMessages.set(socket, (this.handledMessages.get(socket) ?? 0) + 1);

        const game = this.findGameForUser(socket.user.username);

        if (!game) {
            return;
        }

        if (command === 'leavegame') {
            return this.onLeaveGame(socket);
        }

        // Only the sender is answered, so its handled message count still catches up
        if (!GameCommands.isCommand(command)) {
            this.sendGameState(game, socket.user.username);
            return;
        }

        this.runAndCatchErrors(game, () => {
            const before = GameCommands.isGameAction(command)
                ? game.moveMarker(socket.user.username)
                : undefined;

            game.commands[command](socket.user.username, ...args);

            game.continue();

            game.noteMoveSince(socket.user.username, before);

            this.sendGameState(game);
        });
    }
}

module.exports = GameServer;
