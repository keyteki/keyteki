const { Server } = require('socket.io');
const Socket = require('./socket.js');
const jwt = require('jsonwebtoken');

const logger = require('./log');
const PendingGame = require('./pendinggame');
const GameRouter = require('./gamerouter');
const ServiceFactory = require('./services/ServiceFactory');
const DeckService = require('./services/DeckService');
const UserService = require('./services/UserService');
const ConfigService = require('./services/ConfigService');
const User = require('./models/User');
const { chatReportTarget, parseReport, reportResult, userReportTarget } = require('./reports');
const { sortBy } = require('./Array');

class Lobby {
    constructor(server, options = {}) {
        this.sockets = {};
        this.socketsByName = {};
        this.users = {};
        this.games = {};
        this.configService = options.configService || new ConfigService();
        this.messageService = options.messageService || ServiceFactory.messageService();
        this.cardService = options.cardService || ServiceFactory.cardService(options.configService);
        this.userService = options.userService || new UserService(options.configService);
        this.deckService =
            options.deckService || new DeckService(this.configService, this.cardService);
        this.router = options.router || new GameRouter(this.configService);
        this.reportService = options.reportService || ServiceFactory.reportService();

        this.router.on('onGameClosed', this.onGameClosed.bind(this));
        this.router.on('onGameRematch', this.onGameRematch.bind(this));
        this.router.on('onGameRematchWithNewDecks', this.onGameRematchWithNewDecks.bind(this));
        this.router.on('onPlayerLeft', this.onPlayerLeft.bind(this));
        this.router.on('onWorkerTimedOut', this.onWorkerTimedOut.bind(this));
        this.router.on('onNodeReconnected', this.onNodeReconnected.bind(this));
        this.router.on('onNodeReconnected', (nodeName, games) =>
            this.syncChatBans(nodeName, Object.values(games))
        );
        this.router.on('onWorkerStarted', this.onWorkerStarted.bind(this));
        this.router.on('onReport', this.onGameReport.bind(this));

        this.userService.on('onBlocklistChanged', this.onBlocklistChanged.bind(this));
        this.userService.on('onChatBanChanged', this.onChatBanChanged.bind(this));
        this.userService.on('onUserRenamed', this.onUserRenamed.bind(this));
        this.reportService.on('reportsChanged', () => this.broadcastReportCount());
        this.reportService.on('warningsChanged', this.onWarningsChanged.bind(this));

        this.io =
            options.io ||
            new Server(server, {
                perMessageDeflate: false,
                pingTimeout: 30000
            });
        this.io.use(this.handshake.bind(this));
        this.io.on('connection', this.onConnection.bind(this));

        this.messageService.on('messageDeleted', (messageId, user) => {
            for (const socket of Object.values(this.sockets)) {
                if (socket.user === user || (socket.user && socket.user.hasUserBlocked(user))) {
                    continue;
                }

                if (
                    socket.user &&
                    socket.user.permissions &&
                    socket.user.permissions.canModerateChat
                ) {
                    socket.send('removemessage', messageId, user.username);
                } else {
                    socket.send('removemessage', messageId);
                }
            }
        });

        options.isUserInGame = (username) => !!this.findGameForUser(username);

        setInterval(() => this.clearStalePendingGames(), 60 * 1000); // every minute
        setInterval(() => this.clearOldRefreshTokens(), 2 * 60 * 60 * 1000); // every 2 hours
        setInterval(() => this.deckService.refreshDeckStats(), 60 * 60 * 1000); // every hour
        setInterval(() => this.purgeOldReports(), 24 * 60 * 60 * 1000); // every day
    }

    async init() {
        // pre cache card list so the first user to the site doesn't have a slowdown
        await this.cardService.getAllCards();
        // deck records are otherwise only refreshed hourly, which each restart would delay
        this.deckService.refreshDeckStats();
        // A lobby restarted more often than daily would otherwise never purge
        this.purgeOldReports();
        this.cardService.subscribeToUpdates(() => {
            logger.info('Card data updated by fetchdata, clearing cache');
            this.cardService.clearCache();
        });
    }

    // External methods
    getStatus() {
        return this.router.getNodeStatus();
    }

    disableNode(nodeName) {
        return this.router.disableNode(nodeName);
    }

    enableNode(nodeName) {
        return this.router.enableNode(nodeName);
    }

    debugDump() {
        const games = Object.values(this.games).map((game) => {
            const players = Object.values(game.players).map((player) => {
                return {
                    name: player.name,
                    left: player.left,
                    disconnected: player.disconnected,
                    id: player.id
                };
            });

            const spectators = Object.values(game.spectators).map((spectator) => {
                return {
                    name: spectator.name,
                    id: spectator.id
                };
            });

            return {
                name: game.name,
                players: players,
                spectators: spectators,
                id: game.id,
                started: game.started,
                node: game.node ? game.node.identity : 'None',
                startedAt: game.createdAt
            };
        });

        const nodes = this.router.getNodeStatus();

        return {
            games: games,
            nodes: nodes,
            socketCount: Object.values(this.sockets).length,
            userCount: Object.values(this.users).length
        };
    }

    // Helpers
    findGameForUser(user) {
        return Object.values(this.games).find((game) => {
            if (game.spectators[user]) {
                return true;
            }

            const player = game.players[user];

            if (!player || player.left) {
                return false;
            }

            return true;
        });
    }

    getUserList() {
        let userList = Object.values(this.users).map((user) => {
            return user.getShortSummary();
        });

        userList = sortBy(userList, (user) => {
            return user.name.toLowerCase();
        });

        return userList;
    }

    handshake(ioSocket, next) {
        const token = ioSocket.handshake.auth?.token || ioSocket.handshake.query?.token;
        if (token && token !== 'undefined') {
            jwt.verify(token, this.configService.getValue('secret'), (err, user) => {
                if (err) {
                    ioSocket.emit('authfailed');
                    return;
                }

                this.userService
                    .getUserById(user.id)
                    .then((dbUser) => {
                        const socket = this.sockets[ioSocket.id];
                        if (!socket) {
                            logger.error(
                                'Tried to authenticate socket for %s but could not find it',
                                dbUser?.username || user?.username || user?.id
                            );
                            return;
                        }

                        if (!dbUser) {
                            logger.error(
                                'Tried to authenticate socket for %s but user lookup returned no result',
                                user?.username || user?.id
                            );
                            ioSocket.emit('authfailed');
                            ioSocket.disconnect();
                            return;
                        }

                        if (dbUser.disabled) {
                            ioSocket.disconnect();
                            return;
                        }

                        ioSocket.request.user = dbUser.getWireSafeDetails();
                        socket.user = dbUser;
                        this.users[dbUser.username] = socket.user;
                        this.socketsByName[dbUser.username] = socket;

                        this.doPostAuth(socket);
                    })
                    .catch((err) => {
                        logger.error(err);
                    });
            });
        }

        const serverVersion = process.env.VERSION;
        const clientVersion = ioSocket.handshake.auth?.version || ioSocket.handshake.query?.version;
        if (serverVersion && clientVersion && serverVersion !== clientVersion) {
            ioSocket.emit(
                'banner',
                'Your client version is out of date, please refresh or clear your cache to get the latest version'
            );
        }

        next();
    }

    // Actions
    mapGamesToGameSummaries(games) {
        return games
            .map((game) => game.getSummary())
            .sort((a, b) => (a.createdAt > b.createdAt ? 1 : a.createdAt < b.createdAt ? -1 : 0))
            .sort((a, b) => (a.started > b.started ? 1 : a.started < b.started ? -1 : 0))
            .reverse();
    }

    broadcastGameMessage(message, games) {
        if (!Array.isArray(games)) {
            games = [games];
        }

        for (const socket of Object.values(this.sockets)) {
            if (!socket) {
                continue;
            }

            const filteredGames = Object.values(games).filter((game) =>
                game.isVisibleFor(socket.user)
            );
            const gameSummaries = filteredGames.map((game) => game.getSummary());

            socket.send(message, gameSummaries);
        }
    }

    broadcastGameList(socket) {
        let sockets = {};

        if (socket) {
            sockets[socket.id] = socket;
        } else {
            sockets = this.sockets;
        }

        for (const socket of Object.values(sockets)) {
            if (!socket) {
                continue;
            }

            const filteredGames = Object.values(this.games).filter((game) =>
                game.isVisibleFor(socket.user)
            );
            const gameSummaries = this.mapGamesToGameSummaries(filteredGames);

            socket.send('games', gameSummaries);
        }
    }

    sendUserListFilteredWithBlockList(socket, userList) {
        let filteredUsers = userList;

        if (socket.user) {
            filteredUsers = userList.filter((user) => {
                return !socket.user.hasUserBlocked(user);
            });
        }

        socket.send('users', filteredUsers);
    }

    broadcastUserMessage(user, message) {
        for (const socket of Object.values(this.sockets)) {
            if (socket.user === user || (socket.user && socket.user.hasUserBlocked(user))) {
                continue;
            }

            socket.send(message, user.getShortSummary());
        }
    }

    sendGameState(game) {
        if (game.started) {
            return;
        }

        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (!this.sockets[player.id]) {
                logger.info(`Wanted to send to ${player.id} but have no socket`);
                continue;
            }

            this.sockets[player.id].send('gamestate', game.getSummary(player.name));
        }
    }

    clearGamesForNode(nodeName) {
        for (const game of Object.values(this.games)) {
            if (game.node && game.node.identity === nodeName) {
                delete this.games[game.id];
            }
        }

        this.broadcastGameList();
    }

    clearStalePendingGames() {
        const timeout = 15 * 60 * 1000;
        const staleGames = Object.values(this.games).filter(
            (game) => !game.started && Date.now() - game.createdAt > timeout
        );

        for (const game of staleGames) {
            logger.info(`closed pending game ${game.id} due to inactivity`);
            delete this.games[game.id];
        }

        if (staleGames.length > 0) {
            this.broadcastGameMessage('removegame', staleGames);
        }
    }

    clearOldRefreshTokens() {
        logger.info('Starting refresh token cleanup...');

        this.userService.cleanupRefreshTokens().then(() => {
            logger.info('Refresh token cleanup completed.');
        });
    }

    sendFilteredMessages(socket) {
        this.messageService
            .getLastMessagesForUser(socket.user)
            .then((messages) => {
                const messagesToSend = this.filterMessages(messages, socket);
                socket.send('lobbymessages', messagesToSend.reverse());
            })
            .catch((err) => {
                logger.error('Unable to send lobby messages', err);
                socket.send('lobbymessages', []);
            });
    }

    filterMessages(messages, socket) {
        if (!socket.user) {
            return messages;
        }

        return messages.filter((message) => {
            return !socket.user.hasUserBlocked(message.user);
        });
    }

    // Events
    onConnection(ioSocket) {
        const socket = new Socket(ioSocket, { configService: this.configService });

        socket.registerEvent('chat', this.onPendingGameChat.bind(this));
        socket.registerEvent('clearsessions', this.onClearSessions.bind(this));
        socket.registerEvent('connectfailed', this.onConnectFailed.bind(this));
        socket.registerEvent('getnodestatus', this.onGetNodeStatus.bind(this));
        socket.registerEvent('getsealeddeck', this.onGetSealedDeck.bind(this));
        socket.registerEvent('joingame', this.onJoinGame.bind(this));
        socket.registerEvent('leavegame', this.onLeaveGame.bind(this));
        socket.registerEvent('lobbychat', this.onLobbyChat.bind(this));
        socket.registerEvent('motd', this.onMotdChange.bind(this));
        socket.registerEvent('newgame', this.onNewGame.bind(this));
        socket.registerEvent('removegame', this.onRemoveGame.bind(this));
        socket.registerEvent('report', this.onReport.bind(this));
        socket.registerEvent('restartnode', this.onRestartNode.bind(this));
        socket.registerEvent('selectdeck', this.onSelectDeck.bind(this));
        socket.registerEvent('startgame', this.onStartGame.bind(this));
        socket.registerEvent('togglenode', this.onToggleNode.bind(this));
        socket.registerEvent('watchgame', this.onWatchGame.bind(this));

        socket.on('authenticate', this.onAuthenticated.bind(this));
        socket.on('disconnect', this.onSocketDisconnected.bind(this));

        // Answered for guests too, as the reply is how a client finds its login has been lost
        ioSocket.on('ping', (callback) => {
            if (typeof callback === 'function') {
                callback({ username: socket.user?.username });
            }
        });

        this.sockets[ioSocket.id] = socket;

        if (socket.user) {
            this.users[socket.user.username] = socket.user;
            this.socketsByName[socket.user.username] = socket;

            this.broadcastUserMessage(socket.user, 'newuser');
        }

        this.sendUserListFilteredWithBlockList(socket, this.getUserList());
        this.sendFilteredMessages(socket);
        this.broadcastGameList(socket);

        this.messageService
            .getMotdMessage()
            .then((message) => {
                if (message) {
                    socket.send('motd', message);
                }
            })
            .catch((err) => {
                logger.error(err);
            });

        if (!socket.user) {
            return;
        }

        const game = this.findGameForUser(socket.user.username);
        if (game && game.started) {
            this.sendHandoff(socket, game.node, game.id);
        }
    }

    doPostAuth(socket) {
        const user = socket.user;

        if (!user) {
            return;
        }

        this.broadcastUserMessage(user, 'newuser');
        this.sendFilteredMessages(socket);
        this.sendUserListFilteredWithBlockList(socket, this.getUserList());

        this.broadcastGameList(socket);
        this.sendReportCount(socket);
        this.sendPendingWarning(socket);

        const game = this.findGameForUser(user.username);
        if (game && game.started) {
            this.sendHandoff(socket, game.node, game.id);
        }
    }

    onAuthenticated(socket, user) {
        if (socket.user) {
            return;
        }

        this.userService
            .getUserById(user.id)
            .then((dbUser) => {
                if (!dbUser) {
                    logger.error(
                        'Tried to authenticate socket for %s but user lookup returned no result',
                        user?.username || user?.id
                    );
                    socket.send('authfailed');
                    socket.disconnect();
                    return;
                }

                if (dbUser.disabled) {
                    socket.send('authfailed');
                    socket.disconnect();
                    return;
                }

                this.users[dbUser.username] = dbUser;
                this.socketsByName[dbUser.username] = socket;

                socket.user = dbUser;

                this.doPostAuth(socket);
            })
            .catch((err) => {
                logger.error(err);
            });
    }

    onSocketDisconnected(socket, reason) {
        if (!socket) {
            return;
        }

        delete this.sockets[socket.id];

        if (!socket.user) {
            return;
        }

        const { username } = socket.user;
        // A reconnected player's old socket can close after the new one has opened
        const remaining = Object.values(this.sockets).findLast(
            (other) => other.user?.username === username
        );

        if (!remaining) {
            this.broadcastUserMessage(socket.user, 'userleft');

            delete this.users[username];
            delete this.socketsByName[username];
        } else if (this.socketsByName[username] === socket) {
            this.socketsByName[username] = remaining;
        }

        logger.info(`user '${socket.user.username}' disconnected from the lobby: ${reason}`);

        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        game.disconnect(socket.user.username);

        if (game.isEmpty() && !game.tournament) {
            this.broadcastGameMessage('removegame', game);
            delete this.games[game.id];
        } else {
            this.broadcastGameMessage('updategame', game);
            this.sendGameState(game);
        }
    }

    onNewGame(socket, gameDetails) {
        if (!gameDetails || typeof gameDetails !== 'object') {
            return;
        }

        // previousWinner is only ever set by the server for rematches, and only tournament
        // managers may create tournament games (which are kept alive while empty)
        // eslint-disable-next-line no-unused-vars
        const { previousWinner, tournament, challonge, ...details } = gameDetails;
        if (socket.user.permissions.canManageTournaments) {
            details.tournament = tournament;
            details.challonge = challonge;
        }

        gameDetails = details;

        if (!socket.user.permissions.canManageTournaments || !gameDetails.tournament) {
            const existingGame = this.findGameForUser(socket.user.username);
            if (existingGame) {
                return;
            }
        }

        if (gameDetails.quickJoin) {
            const allowBots = gameDetails.allowBots !== false;
            const openGames = sortBy(Object.values(this.games), (game) => game.createdAt).filter(
                (game) =>
                    !game.started &&
                    game.gameType === gameDetails.gameType &&
                    game.gameFormat === gameDetails.gameFormat &&
                    Object.values(game.players).length < 2 &&
                    !game.password &&
                    !game.gamePrivate &&
                    game.isVisibleFor(socket.user) &&
                    (game.allowBots || !socket.user.isBot) &&
                    (allowBots || !game.hasBot())
            );
            const gameToJoin = openGames.find((game) => !game.hasBot()) || openGames[0];

            if (gameToJoin) {
                const message = gameToJoin.join(socket.id, socket.user);
                if (message) {
                    socket.send('passworderror', message);

                    return;
                }

                socket.joinChannel(gameToJoin.id);

                this.sendGameState(gameToJoin);
                this.broadcastGameMessage('updategame', gameToJoin);

                return;
            }
        }

        const game = new PendingGame(socket.user, gameDetails);
        game.newGame(socket.id, socket.user, gameDetails.password, !game.challonge);
        socket.joinChannel(game.id);

        this.sendGameState(game);

        this.games[game.id] = game;
        this.broadcastGameMessage('newgame', game);
    }

    onJoinGame(socket, gameId, password) {
        const existingGame = this.findGameForUser(socket.user.username);
        if (existingGame) {
            return;
        }

        const game = this.games[gameId];
        if (!game) {
            return;
        }

        const message = game.join(socket.id, socket.user, password);
        if (message) {
            socket.send('passworderror', message);

            return;
        }

        socket.joinChannel(game.id);

        this.sendGameState(game);
        this.broadcastGameMessage('updategame', game);
    }

    onStartGame(socket, gameId) {
        const game = this.games[gameId];

        if (!game || game.started) {
            return;
        }

        if (
            Object.values(game.getPlayers()).some((player) => {
                return !player.deck;
            })
        ) {
            return;
        }

        if (!game.isOwner(socket.user.username)) {
            return;
        }

        const gameNode = this.router.startGame(game);
        if (!gameNode) {
            socket.send('gameerror', 'No game nodes available. Try again later.');
            return;
        }

        game.node = gameNode;
        game.started = true;

        this.broadcastGameMessage('updategame', game);

        for (const player of Object.values(game.getPlayersAndSpectators())) {
            const socket = this.sockets[player.id];

            if (!socket || !socket.user) {
                logger.error(`Wanted to handoff to ${player.name}, but couldn't find a socket`);
                continue;
            }

            this.sendHandoff(socket, gameNode, game.id);
        }
    }

    sendHandoff(socket, gameNode, gameId) {
        const user = socket.user.getWireSafeDetails();
        const authToken = jwt.sign(user, this.configService.getValue('secret'), {
            expiresIn: '5m'
        });

        const handoffData = {
            authToken: authToken,
            gameId: gameId,
            name: gameNode.identity,
            port: gameNode.port,
            protocol: gameNode.protocol,
            user: user
        };

        if (gameNode.address) {
            handoffData.address = gameNode.address;
        }

        socket.send('handoff', handoffData);
    }

    onWatchGame(socket, gameId, password) {
        const existingGame = this.findGameForUser(socket.user.username);
        if (existingGame) {
            return;
        }

        const game = this.games[gameId];
        if (!game) {
            return;
        }

        const message = game.watch(socket.id, socket.user, password);
        if (message) {
            socket.send('passworderror', message);

            return;
        }

        socket.joinChannel(game.id);

        if (game.started) {
            this.router.addSpectator(game, socket.user.getGameNodeDetails());
            this.sendHandoff(socket, game.node, game.id);
        } else {
            this.sendGameState(game);
        }
    }

    onLeaveGame(socket) {
        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        socket.send('cleargamestate');
        socket.leaveChannel(game.id);
        this.removeFromPendingGame(game, socket.user.username);
    }

    removeFromPendingGame(game, username) {
        game.leave(username);

        if (game.isEmpty() && !game.tournament) {
            delete this.games[game.id];
            this.broadcastGameMessage('removegame', game);
        } else {
            this.sendGameState(game);
            this.broadcastGameMessage('updategame', game);
        }
    }

    onPendingGameChat(socket, message) {
        if (typeof message !== 'string') {
            return;
        }

        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        if (socket.user.chatBanned) {
            socket.send('chatbanned');
            return;
        }

        game.chat(socket.user.username, message);
        this.sendGameState(game);
    }

    async onLobbyChat(socket, message) {
        if (typeof message !== 'string' || !message.trim()) {
            return;
        }

        if (socket.user.chatBanned) {
            socket.send('chatbanned');
            return;
        }

        if (
            Date.now() - socket.user.registered <
            this.configService.getValue('minLobbyChatTime') * 1000
        ) {
            socket.send('nochat');
            return;
        }

        const chatMessage = {
            message: message.substring(0, Math.min(512, message.length)),
            time: new Date()
        };
        const newMessage = await this.messageService.addMessage(chatMessage, socket.user);
        newMessage.user = socket.user.getShortSummary();

        for (const s of Object.values(this.sockets)) {
            if (s.user && s.user.hasUserBlocked(socket.user)) {
                continue;
            }

            s.send('lobbychat', newMessage);
        }
    }

    onGetSealedDeck(socket, gameId) {
        const game = this.games[gameId];
        if (!game) {
            return;
        }

        Promise.all([
            this.cardService.getAllCards(),
            this.deckService.getSealedDeck(game.expansions)
        ])
            .then((results) => {
                const [cards, deck] = results;

                for (const card of deck.cards) {
                    card.card = cards[card.id];
                }

                deck.status = {
                    basicRules: true,
                    extendedStatus: [],
                    flagged: false,
                    noUnreleasedCards: true,
                    officialRole: true,
                    usageLevel: 0,
                    verified: true
                };

                game.selectDeck(socket.user.username, deck);

                this.sendGameState(game);
            })
            .catch((err) => {
                logger.info(err);

                return;
            });
    }

    onSelectDeck(socket, gameId, deckId, isStandalone) {
        const game = this.games[gameId];
        if (!game) {
            return;
        }

        return Promise.all([
            this.cardService.getAllCards(),
            isStandalone
                ? this.deckService.getStandaloneDeckById(deckId)
                : this.deckService.getById(deckId)
        ])
            .then((results) => {
                const [cards, deck] = results;

                if (!deck || (!isStandalone && deck.username !== socket.user.username)) {
                    return;
                }

                for (const card of deck.cards) {
                    const house = card.house;

                    card.card = cards[card.id];
                    if (house) {
                        card.house = house;
                    }
                }

                let deckUsageLevel = 0;
                if (
                    deck.usageCount >
                    this.configService.getValueForSection('lobby', 'lowerDeckThreshold')
                ) {
                    deckUsageLevel = 1;
                }

                if (
                    deck.usageCount >
                    this.configService.getValueForSection('lobby', 'middleDeckThreshold')
                ) {
                    deckUsageLevel = 2;
                }

                if (
                    deck.usageCount >
                    this.configService.getValueForSection('lobby', 'upperDeckThreshold')
                ) {
                    deckUsageLevel = 3;
                }

                let hasEnhancementsSet = true;
                if (deck.cards.some((c) => c.enhancements && c.enhancements[0] === '')) {
                    hasEnhancementsSet = false;
                }

                if (isStandalone) {
                    deck.verified = true;
                }

                deck.status = {
                    basicRules: hasEnhancementsSet,
                    extendedStatus: [],
                    noUnreleasedCards: true,
                    officialRole: true,
                    usageLevel: deckUsageLevel,
                    verified: !!deck.verified,
                    impossible: isStandalone && deck.id >= 5
                };

                deck.usageCount = 0;

                if (game.gameFormat === 'alliance') {
                    deck.name = 'Alliance Deck';
                }

                game.selectDeck(socket.user.username, deck);

                this.sendGameState(game);
            })
            .catch((err) => {
                logger.info(err);

                return;
            });
    }

    onConnectFailed(socket) {
        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        logger.info("user '%s' failed to handoff to game server", socket.user.username);
        this.router.notifyFailedConnect(game, socket.user.username);
    }

    onRemoveGame(socket, gameId) {
        if (!socket.user.permissions.canManageGames) {
            return;
        }

        const game = this.games[gameId];
        if (!game) {
            return;
        }

        logger.info(`${socket.user.username} closed game ${game.id} (${game.name}) forcefully`);

        if (!game.started) {
            delete this.games[game.id];
        } else {
            this.router.closeGame(game);
        }

        this.broadcastGameMessage('removegame', game);
    }

    onGetNodeStatus(socket) {
        if (!socket.user.permissions.canManageNodes) {
            return;
        }

        socket.send('nodestatus', this.router.getNodeStatus());
    }

    onToggleNode(socket, node) {
        if (!socket.user.permissions.canManageNodes) {
            return;
        }

        this.router.toggleNode(node);

        socket.send('nodestatus', this.router.getNodeStatus());
    }

    onRestartNode(socket, node) {
        if (!socket.user.permissions.canManageNodes) {
            return;
        }

        this.router.restartNode(node);

        socket.send('nodestatus', this.router.getNodeStatus());
    }

    onMotdChange(socket, motd) {
        if (!socket.user.permissions.canManageMotd) {
            return;
        }

        const newMotd =
            motd && motd.message
                ? {
                      message: motd.message,
                      motdType: motd.motdType,
                      type: 'motd',
                      time: new Date()
                  }
                : {};

        this.messageService
            .setMotdMessage(newMotd, socket.user)
            .then(() => {
                this.io.emit('motd', { message: newMotd.message, motdType: newMotd.motdType });
            })
            .catch((err) => {
                logger.error(err);
            });
    }

    // router Events
    onGameClosed(gameId) {
        const game = this.games[gameId];

        if (!game) {
            return;
        }

        this.broadcastGameMessage('removegame', game);
        delete this.games[gameId];
    }

    onGameRematch(oldGame) {
        const gameId = oldGame.gameId;
        const game = this.games[gameId];

        if (!game) {
            return;
        }

        this.broadcastGameMessage('removegame', game);
        delete this.games[gameId];

        const newGame = new PendingGame(game.owner, {
            adaptive: game.adaptive,
            allowBots: game.allowBots,
            gameFormat: game.gameFormat,
            gameTimeLimit: game.gameTimeLimit,
            gameType: game.gameType,
            hideDeckLists: game.hideDeckLists,
            showHand: game.showHand,
            allowSpectators: game.allowSpectators,
            spectators: game.spectators,
            swap: oldGame.swap,
            useGameTimeLimit: game.useGameTimeLimit
        });
        newGame.rematch = true;
        newGame.previousWinner = oldGame.winner;

        const owner = game.getPlayerOrSpectator(game.owner.username);
        if (!owner) {
            logger.error("Tried to rematch but the owner wasn't in the game");
            return;
        }

        const socket = this.socketsByName[owner.name];
        if (!socket) {
            logger.error("Tried to rematch but the owner's socket has gone away");
            return;
        }

        this.games[newGame.id] = newGame;
        newGame.newGame(socket.id, socket.user);

        socket.joinChannel(newGame.id);
        this.sendGameState(newGame);
        this.broadcastGameMessage('newgame', newGame);

        const ownerDeck =
            owner.deck || (oldGame.players || []).find((x) => x.name === owner.name)?.deck;

        if (!ownerDeck || !ownerDeck.id) {
            logger.error(`Tried to rematch but ${owner.name} has no deck selected`);
            return;
        }

        const promises = [
            this.onSelectDeck(
                socket,
                newGame.id,
                ownerDeck.id,
                ownerDeck.isStandalone || ownerDeck.is_standalone
            )
        ];

        for (const player of Object.values(game.getPlayers()).filter(
            (player) => player.name !== owner.username && !player.left
        )) {
            const socket = this.socketsByName[player.name];

            if (!socket) {
                logger.warn(
                    `Tried to add ${player.name} to a rematch but couldn't find their socket`
                );
                continue;
            }

            const playerDeck =
                player.deck || (oldGame.players || []).find((x) => x.name === player.name)?.deck;

            if (!playerDeck || !playerDeck.id) {
                logger.warn(`Tried to rematch but ${player.name} has no deck selected`);
                continue;
            }

            newGame.join(socket.id, player.user);
            promises.push(
                this.onSelectDeck(
                    socket,
                    newGame.id,
                    playerDeck.id,
                    playerDeck.isStandalone || playerDeck.is_standalone
                )
            );
        }

        for (const player of Object.values(game.getPlayers())) {
            const oldPlayer = oldGame.players.find((x) => x.name === player.name);

            if (oldPlayer && oldPlayer.wins) {
                if (!newGame.players[player.name]) {
                    logger.warn(
                        `Tried to set ${player.name} wins but couldn't find them in the game`
                    );
                    continue;
                }

                newGame.players[player.name].wins = oldPlayer.wins;
            }
        }

        for (const spectator of game.getSpectators()) {
            const socket = this.socketsByName[spectator.name];

            if (!socket) {
                logger.warn(
                    `Tried to add ${spectator.name} to spectate a rematch but couldn't find their socket`
                );
                continue;
            }

            newGame.watch(socket.id, spectator.user);
        }

        // Set the password after everyone has joined, so we don't need to worry about overriding the password, or storing it unencrypted/hashed
        newGame.password = game.password;

        Promise.all(promises).then(() => {
            this.onStartGame(socket, newGame.id);
        });
    }

    onGameRematchWithNewDecks(oldGame) {
        const gameId = oldGame.gameId;
        const game = this.games[gameId];

        if (!game) {
            return;
        }

        this.broadcastGameMessage('removegame', game);
        delete this.games[gameId];

        const newGame = new PendingGame(game.owner, {
            adaptive: game.adaptive,
            allowBots: game.allowBots,
            gameFormat: game.gameFormat,
            gameTimeLimit: game.gameTimeLimit,
            gameType: game.gameType,
            hideDeckLists: game.hideDeckLists,
            showHand: game.showHand,
            allowSpectators: game.allowSpectators,
            spectators: game.spectators,
            swap: false,
            useGameTimeLimit: game.useGameTimeLimit
        });
        newGame.rematch = true;
        newGame.previousWinner = oldGame.winner;

        const owner = game.getPlayerOrSpectator(game.owner.username);
        if (!owner) {
            logger.error("Tried to rematch but the owner wasn't in the game");
            return;
        }

        const socket = this.socketsByName[owner.name];
        if (!socket) {
            logger.error("Tried to rematch but the owner's socket has gone away");
            return;
        }

        this.games[newGame.id] = newGame;
        newGame.newGame(socket.id, socket.user);

        socket.joinChannel(newGame.id);
        this.sendGameState(newGame);
        this.broadcastGameMessage('newgame', newGame);

        const ownerDeck =
            owner.deck || (oldGame.players || []).find((x) => x.name === owner.name)?.deck;

        if (!ownerDeck || !ownerDeck.id) {
            logger.error(`Tried to rematch with new decks but ${owner.name} has no deck selected`);
            return;
        }

        this.onSelectDeck(
            socket,
            newGame.id,
            ownerDeck.id,
            ownerDeck.isStandalone || ownerDeck.is_standalone
        );

        for (const player of Object.values(game.getPlayers()).filter(
            (player) => player.name !== owner.username && !player.left
        )) {
            const socket = this.socketsByName[player.name];

            if (!socket) {
                logger.warn(
                    `Tried to add ${player.name} to a rematch but couldn't find their socket`
                );
                continue;
            }
            player.deck = [];

            newGame.join(socket.id, player.user);
            socket.joinChannel(newGame.id);
        }

        for (const player of Object.values(game.getPlayers())) {
            const oldPlayer = oldGame.players.find((x) => x.name === player.name);

            if (oldPlayer && oldPlayer.wins) {
                if (!newGame.players[player.name]) {
                    logger.warn(
                        `Tried to set ${player.name} wins but couldn't find them in the game`
                    );
                    continue;
                }

                newGame.players[player.name].wins = oldPlayer.wins;
            }
        }

        for (const spectator of game.getSpectators()) {
            const socket = this.socketsByName[spectator.name];

            if (!socket) {
                logger.warn(
                    `Tried to add ${spectator.name} to spectate a rematch but couldn't find their socket`
                );
                continue;
            }

            newGame.watch(socket.id, spectator.user);
        }

        // Set the password after everyone has joined, so we don't need to worry about overriding the password, or storing it unencrypted/hashed
        newGame.password = game.password;

        this.sendGameState(newGame);
        this.broadcastGameMessage('updategame', newGame);
    }

    onPlayerLeft(gameId, player) {
        const game = this.games[gameId];

        if (!game) {
            return;
        }

        game.leave(player);

        if (game.isEmpty()) {
            this.broadcastGameMessage('removegame', game);
            delete this.games[gameId];
        } else {
            this.broadcastGameMessage('updategame', game);
        }
    }

    async onReport(socket, request, ack) {
        const reply = typeof ack === 'function' ? ack : () => {};
        const { report, error } = parseReport(request);
        if (error) {
            reply({ success: false, message: error });
            return;
        }

        const username = socket.user.username;
        const game = this.findGameForUser(username);
        let target;
        if (request.source === 'lobby' && Number.isInteger(request.messageId)) {
            let snapshot;
            try {
                snapshot = await this.messageService.getReportSnapshot(request.messageId, username);
            } catch (err) {
                logger.error('Failed to look up a reported lobby message', err);
                reply(reportResult({ error: 'failed' }));
                return;
            }
            target = snapshot && {
                source: 'lobby',
                reference: String(request.messageId),
                reportedUsername: snapshot.from,
                reportedUserId: snapshot.fromId,
                snapshot: { messages: snapshot.messages }
            };
        } else if (request.source === 'pendinggame' && game && !game.started) {
            target = chatReportTarget('pendinggame', game, request.messageId, username);
        } else if (request.source === 'user') {
            // Once a game starts its chat is on the game node, and the lobby only has what was said before
            target = userReportTarget(request.username, game, { includeChat: !game?.started });
        }

        reply(await this.fileReport({ username, id: socket.user.id }, target, report));
    }

    async onGameReport(identity, { requestId, reporter, reporterId, target, report }) {
        const result = await this.fileReport(
            { username: reporter, id: reporterId },
            target,
            parseReport(report).report
        );

        this.router.sendReportResult(identity, requestId, result);
    }

    async fileReport(reporter, target, report) {
        if (!target || !report) {
            return reportResult({ error: 'notfound' });
        }

        try {
            return reportResult(
                await this.reportService.createReport({
                    reporter: reporter.username,
                    reporterId: reporter.id,
                    ...target,
                    ...report
                })
            );
        } catch (err) {
            logger.error('Failed to save report', err);

            return reportResult({ error: 'failed' });
        }
    }

    async sendReportCount(socket) {
        if (!socket.user?.permissions?.canModerateChat) {
            return;
        }

        try {
            socket.send('reportcount', await this.reportService.countOpen());
        } catch (err) {
            logger.error('Failed to count open reports', err);
        }
    }

    async broadcastReportCount() {
        const moderators = Object.values(this.sockets).filter(
            (socket) => socket.user?.permissions?.canModerateChat
        );
        if (moderators.length === 0) {
            return;
        }

        try {
            const count = await this.reportService.countOpen();
            for (const socket of moderators) {
                socket.send('reportcount', count);
            }
        } catch (err) {
            logger.error('Failed to count open reports', err);
        }
    }

    async purgeOldReports() {
        try {
            const purged = await this.reportService.purgeOldReports();
            if (purged > 0) {
                logger.info(`Deleted ${purged} reports and warnings past their retention period`);
            }
        } catch (err) {
            logger.error('Failed to delete old reports', err);
        }
    }

    // A warning given while this socket was away or logging in had no socket to be sent to
    async sendPendingWarning(socket) {
        try {
            if (await this.reportService.getPendingWarning(socket.user.id)) {
                socket.send('warned');
            }
        } catch (err) {
            logger.error('Failed to look up pending warnings', err);
        }
    }

    onWarningsChanged(userId) {
        for (const socket of Object.values(this.sockets)) {
            if (socket.user?.id === userId) {
                socket.send('warned');
            }
        }
    }

    // The lobby can hold more than one copy of a user, as each socket and game keeps the one it was given
    onChatBanChanged({ username, chatBanned }) {
        const copies = new Set();
        if (this.users[username]) {
            copies.add(this.users[username]);
        }

        for (const socket of Object.values(this.sockets)) {
            if (socket.user?.username === username) {
                copies.add(socket.user);
            }
        }

        for (const game of Object.values(this.games)) {
            const player = game.getPlayerOrSpectator(username);
            if (player) {
                copies.add(player.user);
            }
        }

        for (const user of copies) {
            user.chatBanned = chatBanned;
        }

        this.router.setChatBanned(username, chatBanned);
    }

    onUserRenamed({ oldUsername, newUsername, forced }) {
        const oldEntry = oldUsername.toLowerCase();
        const newEntry = newUsername.toLowerCase();
        const users = new Set([
            ...Object.values(this.users),
            ...Object.values(this.sockets).map((socket) => socket.user)
        ]);
        const blockers = new Set();
        for (const user of users) {
            if (user?.blockList.includes(oldEntry)) {
                user.blockList = user.blockList.map((entry) =>
                    entry === oldEntry ? newEntry : entry
                );
                blockers.add(user.username);
            }
        }
        for (const socket of Object.values(this.sockets)) {
            if (blockers.has(socket.user?.username)) {
                socket.send('blockedplayerrenamed', { from: oldEntry, to: newEntry });
            }
        }

        if (!forced) {
            this.moveSessionsToNewName(oldUsername);
            return;
        }

        logger.info(`${oldUsername} was renamed to ${newUsername} by a moderator`);

        const game = this.findGameForUser(oldUsername);
        if (game && !game.started) {
            this.removeFromPendingGame(game, oldUsername);
        } else if (game?.spectators[oldUsername]) {
            this.router.removeSpectator(game, oldUsername);
        } else if (game) {
            this.router.closeGame(game);
        }

        for (const socket of Object.values(this.sockets)) {
            if (socket.user?.username === oldUsername) {
                socket.send('renamed', newUsername);
                socket.disconnect();
            }
        }
    }

    async moveSessionsToNewName(oldUsername) {
        const sockets = Object.values(this.sockets).filter(
            (socket) => socket.user?.username === oldUsername
        );
        if (sockets.length === 0) {
            return;
        }

        const oldUser = sockets[0].user;
        let user;
        try {
            user = await this.userService.getUserById(oldUser.id);
        } catch (err) {
            logger.error('Failed to look up a renamed user', err);
        }
        if (!user) {
            return;
        }

        for (const socket of sockets) {
            socket.user = user;
        }
        delete this.users[oldUsername];
        delete this.socketsByName[oldUsername];
        this.users[user.username] = user;
        this.socketsByName[user.username] = sockets.at(-1);

        this.broadcastUserMessage(oldUser, 'userleft');
        this.broadcastUserMessage(user, 'newuser');
    }

    onBlocklistChanged(user) {
        const updatedUser = this.users[user.username];

        if (!updatedUser) {
            return;
        }

        const socket = this.socketsByName[user.username];
        if (!socket) {
            updatedUser.blockList = user.blockList;
            return;
        }

        const oldBlockList = updatedUser.blockList || [];
        const newBlockList = user.blockList || [];

        const added = newBlockList.filter((entry) => !oldBlockList.includes(entry));
        const removed = oldBlockList.filter((entry) => !newBlockList.includes(entry));

        // Blocks hide games both ways, so the other player's list can change too
        const affected = [...added, ...removed]
            .map((name) =>
                Object.values(this.users).find((other) => other.username.toLowerCase() === name)
            )
            .filter(Boolean);
        const visibleBefore = new Map(
            [updatedUser, ...affected].map((viewer) => [
                viewer,
                Object.values(this.games).filter((game) => game.isVisibleFor(viewer))
            ])
        );

        updatedUser.blockList = user.blockList;

        // Send targeted removals for newly blocked users
        for (const blockedName of added) {
            const blockedUser = Object.values(this.users).find(
                (u) => u.username.toLowerCase() === blockedName
            );
            if (blockedUser) {
                socket.send('userleft', blockedUser.getShortSummary());
            }
        }

        // Send targeted additions for newly unblocked users
        for (const unblockedName of removed) {
            const unblockedUser = Object.values(this.users).find(
                (u) => u.username.toLowerCase() === unblockedName
            );
            if (unblockedUser) {
                socket.send('newuser', unblockedUser.getShortSummary());
            }
        }

        for (const [viewer, before] of visibleBefore) {
            const viewerSocket =
                viewer === updatedUser ? socket : this.socketsByName[viewer.username];
            if (viewerSocket) {
                this.sendGameVisibilityChanges(viewerSocket, viewer, before);
            }
        }
    }

    sendGameVisibilityChanges(socket, viewer, visibleBefore) {
        const visibleNow = Object.values(this.games).filter((game) => game.isVisibleFor(viewer));
        const gamesToRemove = visibleBefore.filter((game) => !visibleNow.includes(game));
        const gamesToAdd = visibleNow.filter((game) => !visibleBefore.includes(game));

        if (gamesToRemove.length > 0) {
            socket.send(
                'removegame',
                gamesToRemove.map((game) => game.getSummary())
            );
        }

        if (gamesToAdd.length > 0) {
            socket.send(
                'newgame',
                gamesToAdd.map((game) => game.getSummary())
            );
        }
    }

    onWorkerTimedOut(nodeName) {
        this.clearGamesForNode(nodeName);
    }

    onWorkerStarted() {}

    onClearSessions(socket, username) {
        if (!socket.user.permissions.canManageUsers || typeof username !== 'string') {
            return;
        }

        logger.info(`${socket.user.username} cleared sessions for ${username}`);

        return this.userService.clearUserSessions(username).then((success) => {
            if (!success) {
                logger.error(`Failed to clear sessions for user ${username}`);
                return;
            }

            const game = this.findGameForUser(username);

            if (game) {
                logger.info(
                    `closed game ${game.id} (${game.name}) forcefully due to clear session on ${username}`
                );

                if (!game.started) {
                    delete this.games[game.id];
                } else {
                    this.router.closeGame(game);
                }
            }

            const socket = Object.values(this.sockets).find((socket) => {
                return socket.user && socket.user.username === username;
            });

            if (socket) {
                socket.disconnect();
            }
        });
    }

    async syncChatBans(nodeName, games) {
        const people = games.flatMap((game) => [
            ...Object.values(game.players),
            ...Object.values(game.spectators)
        ]);
        const ids = people.map((person) => person.user?.id).filter(Boolean);
        if (ids.length === 0) {
            return;
        }

        let bans;
        try {
            bans = await this.userService.getChatBans(ids);
        } catch (err) {
            logger.error('Failed to look up chat bans for a reconnected node', err);
            return;
        }

        for (const person of people) {
            const banned = bans.get(person.user?.id);
            if (banned !== undefined && banned !== !!person.user.chatBanned) {
                this.router.setChatBanned(person.name, banned, nodeName);
            }
        }
    }

    onNodeReconnected(nodeName, games) {
        for (const game of Object.values(games)) {
            const owner = game.players[game.owner];

            if (!owner) {
                logger.error("Got a game where the owner %s wasn't a player", game.owner);
                continue;
            }

            const syncGame = new PendingGame(new User(owner.user), {
                allowBots: game.allowBots,
                allowSpectators: game.allowSpectators,
                gameTimeLimit: game.gameTimeLimit,
                hideDeckLists: game.hideDeckLists,
                muteSpectators: game.muteSpectators,
                name: game.name,
                showHand: game.showHand,
                swap: game.swap,
                useGameTimeLimit: game.useGameTimeLimit
            });
            syncGame.adaptive = game.adaptive;
            syncGame.createdAt = game.startedAt;
            syncGame.gameFormat = game.gameFormat;
            syncGame.gamePrivate = game.gamePrivate;
            syncGame.gameType = game.gameType;
            syncGame.id = game.id;
            syncGame.node = this.router.workers[nodeName];
            syncGame.password = game.password;
            syncGame.started = game.started;

            for (const player of Object.values(game.players)) {
                syncGame.players[player.name] = {
                    id: player.id,
                    name: player.name,
                    owner: game.owner === player.name,
                    user: new User(player.user)
                };
            }

            for (const player of Object.values(game.spectators)) {
                syncGame.spectators[player.name] = {
                    id: player.id,
                    name: player.name,
                    user: new User(player.user)
                };
            }

            this.games[syncGame.id] = syncGame;
        }

        for (const game of Object.values(this.games)) {
            if (
                game.node &&
                game.node.identity === nodeName &&
                Object.values(games).find((nodeGame) => {
                    return nodeGame.id === game.id;
                })
            ) {
                this.games[game.id] = game;
            } else if (game.node && game.node.identity === nodeName) {
                delete this.games[game.id];
            }
        }

        this.broadcastGameList();
    }
}

module.exports = Lobby;
