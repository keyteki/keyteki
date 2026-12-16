const { randomUUID } = require('node:crypto');
const crypto = require('crypto');

const GameChat = require('./game/gamechat.js');
const logger = require('./log');

class PendingGame {
    constructor(owner, details) {
        this.adaptive = details.adaptive;
        this.allowBots = details.allowBots !== false;
        this.allowSpectators = details.allowSpectators;
        this.challonge = details.challonge;
        this.createdAt = new Date();
        this.expansions = details.expansions;
        this.gameChat = new GameChat(this);
        this.gameFormat = details.gameFormat;
        this.gamePrivate = !!details.gamePrivate;
        this.gameTimeLimit = details.gameTimeLimit;
        this.gameType = details.gameType;
        this.hideDeckLists = details.hideDeckLists;
        this.id = randomUUID();
        this.muteSpectators = details.muteSpectators;
        this.name = details.name;
        this.node = {};
        this.owner = owner;
        this.players = {};
        this.previousWinner = details.previousWinner;
        this.showHand = details.showHand;
        this.spectators = {};
        this.started = false;
        this.swap = !!details.swap;
        this.useGameTimeLimit = details.useGameTimeLimit;
        this.rematch = false;
        this.tournament = details.tournament;
    }

    // Getters
    getPlayersAndSpectators() {
        return Object.assign({}, this.players, this.spectators);
    }

    getPlayers() {
        return this.players;
    }

    getSpectators() {
        return Object.values(this.spectators);
    }

    getPlayerOrSpectator(playerName) {
        return this.getPlayersAndSpectators()[playerName];
    }

    getPlayerByName(playerName) {
        return this.players[playerName];
    }

    hasBot() {
        return Object.values(this.players).some((player) => !player.left && player.user.isBot);
    }

    getSaveState() {
        const players = Object.values(this.getPlayers()).map((player) => {
            return {
                houses: player.houses,
                name: player.name,
                wins: player.wins
            };
        });

        return {
            id: this.id,
            adaptive: this.adaptive,
            challonge: this.challonge,
            expansions: this.expansions,
            gameFormat: this.gameFormat,
            gamePrivate: this.gamePrivate,
            gameId: this.id,
            gameType: this.gameType,
            players: players,
            previousWinner: this.previousWinner,
            startedAt: this.createdAt,
            swap: this.swap
        };
    }

    // Actions
    addMessage() {
        this.gameChat.addMessage(...arguments);
    }

    addPlayer(id, user) {
        if (!user) {
            logger.error('Tried to add a player to a game that did not have a user object');
            return;
        }

        this.players[user.username] = {
            id: id,
            name: user.username,
            owner: this.owner.username === user.username,
            user: user,
            wins: 0
        };
    }

    addSpectator(id, user) {
        this.spectators[user.username] = {
            emailHash: user.emailHash,
            id: id,
            name: user.username,
            user: user
        };
    }

    newGame(id, user, password, join) {
        if (password) {
            this.password = crypto.createHash('md5').update(password).digest('hex');
        }

        if (join) {
            this.addPlayer(id, user);
        }
    }

    // Either way round, so neither can join or watch the other's game, even with its link
    isUserBlocked(user) {
        const hasBlocked = (blocker, blocked) =>
            (blocker.blockList || []).includes(blocked.username.toLowerCase());
        const blocks = (other) => hasBlocked(other, user) || hasBlocked(user, other);

        return (
            blocks(this.owner) ||
            Object.values(this.players).some((player) => !player.left && blocks(player.user))
        );
    }

    isFull() {
        return Object.keys(this.players).length >= 2;
    }

    join(id, user, password) {
        if (this.isFull() || this.started) {
            return 'Game full';
        }

        if (this.isUserBlocked(user)) {
            return 'Cannot join game';
        }

        if (user.isBot && !this.allowBots) {
            return 'This game does not allow bot opponents';
        }

        if (this.password) {
            if (crypto.createHash('md5').update(password).digest('hex') !== this.password) {
                return 'Incorrect game password';
            }
        }

        this.addMessage('{0} has joined the game', user.username);
        if (user.isBot) {
            this.addMessage('{0} is an AI bot, not a person', user.username);
        }

        this.addPlayer(id, user);

        if (!this.isOwner(this.owner.username)) {
            const otherPlayer = Object.values(this.players).find(
                (player) => player.name !== this.owner.username
            );

            if (otherPlayer) {
                this.owner = otherPlayer.user;
                otherPlayer.owner = true;
            }
        }

        return undefined;
    }

    watch(id, user, password) {
        if (user && user.permissions && user.permissions.canManageGames) {
            this.addSpectator(id, user);
            this.addMessage('{0} has joined the game as a spectator', user.username);

            return;
        }

        if (!this.allowSpectators) {
            return 'Join not permitted';
        }

        if (this.isUserBlocked(user)) {
            return 'Cannot join game';
        }

        if (this.password) {
            if (crypto.createHash('md5').update(password).digest('hex') !== this.password) {
                return 'Incorrect game password';
            }
        }

        this.addSpectator(id, user);
        this.addMessage('{0} has joined the game as a spectator', user.username);
    }

    leave(playerName) {
        const player = this.getPlayerOrSpectator(playerName);
        if (!player) {
            return;
        }

        if (!this.started) {
            this.addMessage('{0} has left the game', playerName);
        }

        if (this.players[playerName]) {
            this.removeAndResetOwner(playerName);

            if (this.started) {
                this.players[playerName].left = true;
            } else {
                delete this.players[playerName];
            }
        }

        if (this.spectators[playerName]) {
            delete this.spectators[playerName];
        }
    }

    disconnect(playerName) {
        const player = this.getPlayerOrSpectator(playerName);
        if (!player) {
            return;
        }

        if (!this.started) {
            this.addMessage('{0} has disconnected', playerName);
        }

        if (this.players[playerName]) {
            if (!this.started) {
                this.removeAndResetOwner(playerName);

                delete this.players[playerName];
            }
        } else {
            delete this.spectators[playerName];
        }
    }

    chat(playerName, message) {
        const player = this.getPlayerOrSpectator(playerName);
        if (!player) {
            return;
        }

        if (player.user.chatBanned) {
            return;
        }

        this.gameChat.addChatMessage('{0} {1}', player, message);
    }

    selectDeck(playerName, deck) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        if (player.deck) {
            player.deck.selected = false;
        }

        player.deck = deck;
        player.deck.selected = true;
    }

    // interrogators
    isEmpty() {
        return !Object.values(this.getPlayersAndSpectators()).some((player) =>
            this.hasActivePlayer(player.name)
        );
    }

    isOwner(playerName) {
        const player = this.players[playerName];

        if (!player || !player.owner) {
            return false;
        }

        return true;
    }

    removeAndResetOwner(playerName) {
        if (this.isOwner(playerName)) {
            const otherPlayer = Object.values(this.players).find(
                (player) => player.name !== playerName
            );

            if (otherPlayer) {
                this.owner = otherPlayer.user;
                otherPlayer.owner = true;
            }
        }
    }

    hasActivePlayer(playerName) {
        return (
            (this.players[playerName] &&
                !this.players[playerName].left &&
                !this.players[playerName].disconnected) ||
            this.spectators[playerName]
        );
    }

    isVisibleFor(user) {
        if (!user) {
            return true;
        }

        if (user.permissions && user.permissions.canManageGames) {
            return true;
        }

        return !this.isUserBlocked(user);
    }

    // Summary
    getSummary(activePlayer) {
        const playerSummaries = {};
        const playersInGame = Object.values(this.players).filter((player) => !player.left);

        for (const player of playersInGame) {
            let deck;

            if (activePlayer === player.name && player.deck && this.gameFormat !== 'sealed') {
                deck = {
                    name: player.deck.name,
                    record: player.deck.record,
                    selected: player.deck.selected,
                    status: player.deck.status
                };
            } else if (player.deck) {
                deck = {
                    record: player.deck.record,
                    selected: player.deck.selected,
                    status: player.deck.status
                };
            } else {
                deck = {};
            }

            playerSummaries[player.name] = {
                avatar: player.user.avatar,
                deck: activePlayer ? deck : {},
                houses: this.started && player.deck ? player.deck.houses : [],
                id: player.id,
                left: player.left,
                name: player.name,
                owner: player.owner,
                role: player.user.role,
                wins: player.wins
            };
        }

        return {
            adaptive: this.adaptive,
            allowSpectators: this.allowSpectators,
            challonge: this.challonge,
            createdAt: this.createdAt,
            full: this.isFull(),
            gameFormat: this.gameFormat,
            gamePrivate: this.gamePrivate,
            gameType: this.gameType,
            id: this.id,
            messages: activePlayer ? this.gameChat.messages : undefined,
            muteSpectators: this.muteSpectators,
            name: this.name,
            needsPassword: !!this.password,
            node: this.node ? this.node.identity : undefined,
            owner: this.owner.username,
            players: playerSummaries,
            previousWinner: this.previousWinner,
            showHand: this.showHand,
            started: this.started,
            swap: this.swap,
            spectators: Object.values(this.spectators).map((spectator) => {
                return {
                    id: spectator.id,
                    name: spectator.name,
                    avatar: spectator.user.avatar
                };
            }),
            useGameTimeLimit: this.useGameTimeLimit
        };
    }

    getStartGameDetails() {
        const players = {};

        for (const playerDetails of Object.values(this.players)) {
            const { name, user, ...rest } = playerDetails;
            players[name] = {
                name,
                user: user.getGameNodeDetails(),
                ...rest
            };
        }

        const spectators = {};
        for (const spectatorDetails of Object.values(this.spectators)) {
            const { name, user, ...rest } = spectatorDetails;
            spectators[name] = {
                name,
                user: user.getGameNodeDetails(),
                ...rest
            };
        }

        return {
            adaptive: this.adaptive,
            allowBots: this.allowBots,
            allowSpectators: this.allowSpectators,
            challonge: this.challonge,
            createdAt: this.createdAt,
            gameFormat: this.gameFormat,
            gamePrivate: this.gamePrivate,
            gameTimeLimit: this.gameTimeLimit,
            gameType: this.gameType,
            hideDeckLists: this.hideDeckLists,
            id: this.id,
            muteSpectators: this.muteSpectators,
            name: this.name,
            needsPassword: !!this.password,
            owner: this.owner.getGameNodeDetails(),
            players,
            previousWinner: this.previousWinner,
            showHand: this.showHand,
            spectators,
            started: this.started,
            swap: this.swap,
            useGameTimeLimit: this.useGameTimeLimit
        };
    }
}

module.exports = PendingGame;
