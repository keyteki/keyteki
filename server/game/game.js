const EventEmitter = require('events');

const Constants = require('../constants');
const ChatCommands = require('./chatcommands');
const GameCommands = require('./GameCommands');
const GameChat = require('./gamechat');
const EffectEngine = require('./effectengine');
const Player = require('./player');
const Spectator = require('./spectator');
const AnonymousSpectator = require('./anonymousspectator');
const GamePipeline = require('./gamepipeline');
const SetupPhase = require('./gamesteps/setup/setupphase');
const KeyPhase = require('./gamesteps/key/KeyPhase');
const HousePhase = require('./gamesteps/house/HousePhase');
const MainPhase = require('./gamesteps/main/MainPhase');
const ActionWindow = require('./gamesteps/main/actionwindow');
const ReadyPhase = require('./gamesteps/ReadyPhase');
const DrawPhase = require('./gamesteps/draw/drawphase');
const SimpleStep = require('./gamesteps/simplestep');
const LoopGuard = require('./LoopGuard');
const MenuPrompt = require('./gamesteps/menuprompt');
const HandlerMenuPrompt = require('./gamesteps/handlermenuprompt');
const SelectCardPrompt = require('./gamesteps/selectcardprompt');
const OptionsMenuPrompt = require('./gamesteps/OptionsMenuPrompt');
const GameWonPrompt = require('./gamesteps/GameWonPrompt');
const FinalTurn = require('./gamesteps/FinalTurn');
const GameActions = require('./GameActions');
const Effects = require('./effects.js');
const Event = require('./Events/Event');
const { EVENTS } = require('./Events/types');
const EventWindow = require('./Events/EventWindow');
const AbilityResolver = require('./gamesteps/abilityresolver');
const SimultaneousEffectWindow = require('./gamesteps/SimultaneousEffectWindow');
const AbilityContext = require('./AbilityContext');
const MenuCommands = require('./MenuCommands');
const TimeLimit = require('./TimeLimit');
const PlainTextGameChatFormatter = require('./PlainTextGameChatFormatter');
const CardVisibility = require('./CardVisibility');
const DiscardOrder = require('./discardOrder');
const GameStats = require('./GameStats');

const abandonedAfter = 5 * 60 * 1000;
const claimWinAfter = 5 * 60 * 1000;
const claimWinAfterForcePasses = 2;

/**
 * @import {EventName} from './Events/types');
 */

class Game extends EventEmitter {
    constructor(details, options = {}) {
        super();

        this.adaptive = { chains: 0, selection: [], biddingWinner: '' };
        this.allowBots = details.allowBots;
        this.allowSpectators = details.allowSpectators;
        this.cancelPromptUsed = false;
        this.challonge = details.challonge;
        this.chatCommands = new ChatCommands(this);
        this.commands = new GameCommands(this);
        this.createdAt = new Date();
        this.currentAbilityWindow = null;
        this.currentActionWindow = null;
        this.closingDestructionWindow = null;
        this.currentDestructionWindow = null;
        this.currentEventWindow = null;
        this.currentPhase = '';
        this.effectEngine = new EffectEngine(this);
        this.loopGuard = new LoopGuard(this);
        this.gameChat = new GameChat(this);
        this.gameFormat = details.gameFormat;
        this.gamePrivate = details.gamePrivate;
        this.gameTimeLimit = details.gameTimeLimit;
        this.gameType = details.gameType;
        this.hideDeckLists = details.hideDeckLists;
        this.id = details.id;
        this.manualMode = false;
        this.manualModeUsed = false;
        this.muteSpectators = details.muteSpectators;
        this.name = details.name;
        this.owner = details.owner.username;
        this.password = details.password;
        this.pipeline = new GamePipeline();
        this.playStarted = false;
        this.playersAndSpectators = {};
        this.previousWinner = details.previousWinner;
        this.savedGameId = details.savedGameId;
        this.showHand = details.showHand;
        this.started = false;
        this.errorHandling = false;
        this.swap = details.swap;
        this.timeLimit = new TimeLimit(this);
        this.useGameTimeLimit = details.useGameTimeLimit;
        this.startingHandsDrawn = false;
        this.continuePlaying = false;

        this.cardNamesPlayedOrUsed = [];
        this.cardsUsed = [];
        this.omegaCard = null;
        this.cardsPlayed = [];
        this.cardsDiscarded = [];
        this.effectsUsed = [];
        this.propheciesActivated = [];
        this.cardsDiscardedThisPhase = [];
        this.cardsUsedThisPhase = [];
        this.cardsPlayedThisPhase = [];
        this.effectsUsedThisPhase = [];
        this.propheciesActivatedThisPhase = [];
        this.gainsTextBoxSourcesThisPhase = [];
        this.activePlayer = null;
        this.adaptiveFirstDeck = null;
        this.firstPlayer = null;
        this.playedRoundsAfterTime = [];
        this.finalTurnCompleted = false;
        this.jsonForUsers = {};
        this.cardData = options.cardData || [];

        this.cardVisibility = new CardVisibility(this);
        this.discardOrder = new DiscardOrder(this);
        this.pendingAttachments = new Map();
        this.fightCount = 0;
        this.recentFights = [];
        this.stats = new GameStats(this);

        for (const player of Object.values(details.players)) {
            this.playersAndSpectators[player.user.username] = new Player(
                player.id,
                player.user,
                this.owner === player.user.username,
                this
            );
        }

        for (const spectator of Object.values(details.spectators || {})) {
            this.playersAndSpectators[spectator.user.username] = new Spectator(
                spectator.id,
                spectator.user
            );
        }

        this.setMaxListeners(0);

        this.router = options.router;
        this.highTide = null;

        this.lastManualMode = null;

        // Server-side inactivity tracking: when the active player hasn't sent
        // any game commands for the threshold, the opponent can force-pass.
        this.inactivityThresholdMs = 5 * 60 * 1000; // 5 minutes
        this.forcePassAvailable = false; // non-blocking flag exposed in game state
        this.abandonedBy = undefined;
    }

    /*
     * Reports errors from the game engine back to the router
     * @param {type} e
     * @returns {undefined}
     */
    reportError(e) {
        this.router.handleError(this, e);
    }

    /**
     * Adds a message to the in-game chat e.g 'Jadiel draws 1 card'
     * @param {String} message to display (can include {i} references to args)
     * @param {Array} args to match the references in @string
     */
    addMessage() {
        this.gameChat.addMessage(...arguments);
    }

    /**
     * Adds a message to in-game chat with a graphical icon
     * @param {String} one of: 'endofturn', 'success', 'info', 'danger', 'warning'
     * @param {String} message to display (can include {i} references to args)
     * @param {Array} args to match the references in @string
     */
    addAlert() {
        this.gameChat.addAlert(...arguments);
    }

    /**
     * Records that a player has sent a game command. Used to track inactivity.
     * @param {String} playerName
     */
    notePlayerEvent(playerName) {
        const player = this.playersAndSpectators[playerName];
        if (!player || this.isSpectator(player)) {
            return;
        }

        player.lastEventAt = Date.now();

        // Any move ends a run of force-passed turns, whether or not the player was flagged at the time
        player.inactive = false;
        player.forcePassCount = 0;

        // If force-pass is available and the active player acts, cancel it
        if (this.forcePassAvailable && player === this.activePlayer) {
            this.forcePassAvailable = false;
        }

        this.clearAbandonment(player);
    }

    /**
     * What a player's move changes, to tell afterwards whether a command was one. A refused or empty command moves
     * no prompt on and writes nothing to the log, so it doesn't show the player is still playing. Selecting cards
     * doesn't either until the choice is made, on purpose: minutes spent picking keep the opponent waiting too.
     */
    moveMarker(playerName) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return undefined;
        }

        return { logLength: this.gameChat.messages.length, promptId: player.promptState.promptId };
    }

    noteMoveSince(playerName, marker) {
        const player = this.getPlayerByName(playerName);
        if (
            player &&
            marker &&
            (player.promptState.promptId !== marker.promptId ||
                this.gameChat.messages.length !== marker.logLength)
        ) {
            this.notePlayerEvent(playerName);
        }
    }

    /**
     * The player who has kept the game waiting long enough for their opponent to claim the win, if any. Only the
     * time the game waits on a player counts, so being away during the opponent's turn costs nothing.
     * @returns {Player|undefined}
     */
    findAbandonment(now = Date.now()) {
        if (this.finishedAt || !this.started || this.challonge) {
            return undefined;
        }

        return this.getPlayers().find((player) => {
            const opponent = this.getOtherPlayer(player);
            if (player.left || !opponent || opponent.left || opponent.disconnectedAt) {
                return false;
            }

            // Checked whether or not the player is connected, so dropping out can't take back a claim already earned
            if (
                player === this.activePlayer &&
                player.inactive &&
                this.forcePassAvailable &&
                player.forcePassCount >= claimWinAfterForcePasses &&
                this.isIdle(player, 0, now)
            ) {
                return true;
            }

            if (!player.disconnectedAt || !player.awaitedSince) {
                return false;
            }

            // A drop that took many players at once is the site's fault, so its time doesn't count
            const since = Math.max(
                player.disconnectedAt.getTime(),
                player.awaitedSince,
                this.router?.lastOutageAt ?? 0
            );

            return now - since >= claimWinAfter;
        });
    }

    /**
     * Whether the game has waited on a player for at least `threshold` ms without them acting. A player the game
     * is not waiting on is never idle, so an opponent who sits on a reaction prompt can't make them look it.
     */
    isIdle(player, threshold, now = Date.now()) {
        if (!player.awaitedSince) {
            return false;
        }

        return now - Math.max(player.awaitedSince, player.lastEventAt || 0) >= threshold;
    }

    /**
     * Called periodically by the game server sweep, after checkInactivity.
     * @returns {Boolean} true if game state changed (caller should push state)
     */
    checkAbandonment() {
        const player = this.findAbandonment();
        if (player?.name === this.abandonedBy) {
            return false;
        }

        this.abandonedBy = player?.name;
        if (player && !player.abandonmentAnnounced) {
            player.abandonmentAnnounced = true;
            this.addAlert(
                'warning',
                '{0} has kept the game waiting too long. {1} may claim the win, or leave without a result.',
                player,
                this.getOtherPlayer(player)
            );
        }

        return true;
    }

    clearAbandonment(player) {
        player.abandonmentAnnounced = false;
        if (this.abandonedBy === player.name) {
            this.abandonedBy = undefined;
        }
    }

    /**
     * Game command: a player whose opponent has abandoned the game takes the win.
     * @param {String} playerName
     */
    claimWin(playerName) {
        const player = this.getPlayerByName(playerName);
        const absent = this.findAbandonment();
        if (!player || !absent || absent === player || absent.name !== this.abandonedBy) {
            return;
        }

        this.addAlert(
            'warning',
            '{0} claims the win as {1} has abandoned the game',
            player,
            absent
        );
        this.recordWinner(player, 'abandoned');
    }

    /**
     * Called periodically by the game server sweep. Checks if the active player
     * has been inactive and, if so, alerts chat and gives the opponent a prompt
     * to force-pass the turn.
     * @returns {Boolean} true if game state changed (caller should push state)
     */
    checkInactivity() {
        if (this.finishedAt || !this.started || !this.activePlayer) {
            return false;
        }

        if (this.forcePassAvailable) {
            return false;
        }

        const activePlayer = this.activePlayer;
        if (activePlayer.left || activePlayer.disconnectedAt) {
            return false;
        }

        // On the first detection use 5 min; on subsequent force-passed turns
        // trigger immediately (the client grays out the button for 5s instead).
        const threshold = activePlayer.forcePassCount > 0 ? 0 : this.inactivityThresholdMs;

        if (!this.isIdle(activePlayer, threshold)) {
            return false;
        }

        // Find the waiting player
        const waitingPlayer = this.getPlayers().find((p) => p !== activePlayer);
        if (!waitingPlayer || waitingPlayer.left) {
            return false;
        }

        this.forcePassAvailable = true;
        activePlayer.inactive = true;

        // Only show the alert on the first detection. On re-detection after a
        // force-pass the opponent already knows; just re-enable the button.
        if (activePlayer.forcePassCount === 0) {
            this.addAlert(
                'warning',
                '{0} has been inactive for 5 minutes. {1} may force them to pass their turn, or leave the game without recording a loss.',
                activePlayer,
                waitingPlayer
            );
        }

        return true;
    }

    get messages() {
        return this.gameChat.messages;
    }

    getPlainTextLog() {
        const formatter = new PlainTextGameChatFormatter(this.gameChat);
        return formatter.format();
    }

    /**
     * Checks if a player is a spectator
     * @param {Object} player
     * @returns {Boolean}
     */
    isSpectator(player) {
        return player.constructor === Spectator;
    }

    /**
     * Checks whether a player/spectator is still in the game
     * @param {String} playerName
     * @returns {Boolean}
     */
    hasActivePlayer(playerName) {
        return this.playersAndSpectators[playerName] && !this.playersAndSpectators[playerName].left;
    }

    /**
     * Get all players (not spectators) in the game
     * @returns {Player[]}
     */
    getPlayers() {
        return Object.values(this.playersAndSpectators).filter(
            (player) => !this.isSpectator(player)
        );
    }

    /**
     * Returns the Player object (not spectator) for a name
     * @param {String} playerName
     * @returns {Player}
     */
    getPlayerByName(playerName) {
        const player = this.playersAndSpectators[playerName];
        if (player && !this.isSpectator(player)) {
            return player;
        }
    }

    /**
     * Get all players and spectators in the game
     * @returns {Object} {name1: Player, name2: Player, name3: Spectator}
     */
    getPlayersAndSpectators() {
        return this.playersAndSpectators;
    }

    /**
     * Get all spectators in the game
     * @returns {Spectator[]} {name1: Spectator, name2: Spectator}
     */
    getSpectators() {
        return Object.values(this.playersAndSpectators).filter((player) =>
            this.isSpectator(player)
        );
    }

    /**
     * Gets a player other than the one passed (usually their opponent)
     * @param {Player} player
     * @returns {Player}
     */
    getOtherPlayer(player) {
        const otherPlayer = this.getPlayers().find((p) => {
            return p.name !== player.name;
        });

        return otherPlayer;
    }

    /**
     * Returns the visitbility of the card for a given player.
     * @param {import('./Card')} card
     * @param {Player} player
     */
    isCardVisible(card, player) {
        return this.cardVisibility.isVisible(card, player);
    }

    /**
     * Returns the card (i.e. character) with matching uuid from either players
     * 'in play' area.
     * @param {String} cardId
     * @returns Card
     */
    findAnyCardInPlayByUuid(cardId) {
        return this.getPlayers().reduce((card, player) => {
            if (card) {
                return card;
            }

            return player.cardsInPlay.find((card) => card.uuid === cardId);
        }, null);
    }

    /**
     * Returns the card with matching uuid from anywhere in the game
     * @param {String} cardId
     * @returns Card
     */
    findAnyCardInAnyList(cardId) {
        // Search in regular cards and active prophecies
        let card = this.allCards.concat(this.activeProphecies).find((card) => card.uuid === cardId);

        // If not found, search in all prophecy cards (including inactive ones)
        if (!card && this.manualMode) {
            for (const player of this.getPlayers()) {
                if (player.prophecyCards) {
                    card = player.prophecyCards.find((card) => card.uuid === cardId);
                    if (card) {
                        break;
                    }
                }
            }
        }

        return card;
    }

    /**
     * Returns all cards (i.e. characters) which matching the passed predicated
     * function from either players 'in play' area.
     * @param {Function} predicate - card => Boolean
     * @returns {Array} Array of DrawCard objects
     */
    findAnyCardsInPlay(predicate) {
        let foundCards = [];

        for (const player of this.getPlayers()) {
            foundCards = foundCards.concat(player.cardsInPlay.filter(predicate));
        }

        return foundCards;
    }

    get actions() {
        return GameActions;
    }

    get effects() {
        return Effects;
    }

    stopClocks() {
        for (const player of this.getPlayers()) {
            player.stopClock();
        }
    }

    /**
     * This function is called from the client whenever a card is clicked
     * @param {String} sourcePlayer - name of the clicking player
     * @param {String} cardId - uuid of the card clicked
     */
    cardClicked(sourcePlayer, cardId, promptId) {
        const player = this.getPlayerByName(sourcePlayer);

        if (!player || player.isStalePrompt(promptId)) {
            return;
        }

        const card = this.findAnyCardInAnyList(cardId);

        if (!card) {
            return;
        }

        if (this.canReselectHandCard(player, card)) {
            this.dismissHandCardPrompt();
        }

        this.pipeline.handleCardClicked(player, card);
    }

    handCardPromptTitle(prompt) {
        const menuTitleText =
            typeof prompt?.menuTitle === 'string' ? prompt.menuTitle : prompt?.menuTitle?.text;
        const isHandCardPrompt =
            typeof menuTitleText === 'string' &&
            menuTitleText.startsWith('Play ') &&
            Array.isArray(prompt.buttons) &&
            prompt.buttons.some((button) => button.text === 'Cancel') &&
            !!prompt.promptTitle;

        return isHandCardPrompt ? prompt.promptTitle : null;
    }

    canReselectHandCard(
        player,
        card,
        promptTitle = this.handCardPromptTitle(player.currentPrompt())
    ) {
        return card.location === 'hand' && !!promptTitle && promptTitle !== card.name;
    }

    dismissHandCardPrompt() {
        this.pipeline.cancelStep();
        this.pipeline.continue();
    }

    facedownCardClicked(playerName, location, controllerName, isProvince = false) {
        const player = this.getPlayerByName(playerName);
        const controller = this.getPlayerByName(controllerName);
        if (!player || !controller) {
            return;
        }

        const list = controller.getSourceList(location);
        if (!list) {
            return;
        }

        const card = list.find((card) => !isProvince === !card.isProvince);
        if (card) {
            return this.pipeline.handleCardClicked(player, card);
        }
    }

    /**
     * This function is called by the client when a card menu item is clicked
     * @param {String} sourcePlayer - name of clicking player
     * @param {String} cardId - uuid of card whose menu was clicked
     * @param {Object} menuItem - { command: String, text: String, arg: String, method: String }
     */
    menuItemClick(sourcePlayer, cardId, menuItem) {
        const player = this.getPlayerByName(sourcePlayer);
        const card = this.findAnyCardInAnyList(cardId);
        if (!player || !card) {
            return;
        }

        if (menuItem.command === 'click') {
            this.cardClicked(sourcePlayer, cardId);
            return;
        }

        MenuCommands.cardMenuClick(menuItem, this, player, card);
        this.checkGameState(true, player);
    }

    /**
     * This function is called from the client whenever a card is dragged from
     * one place to another
     * @param {String} playerName
     * @param {String} cardId - uuid of card
     * @param {String} source - area where the card was dragged from
     * @param {String} target - area where the card was dropped
     * @param {String} [at] - when target is 'under', the uuid of the card in play it was put under; when target is
     * 'play area', the flank ('left' or 'right') it was dropped on, 'deploy-left' or 'deploy-right' for between creatures
     * (or 'deploy' to be asked which side), or 'upgrade' to play it as an upgrade; when target is
     * 'fight', the uuid of the creature to fight
     * @param {String} [promptId] - the prompt open when it was dropped; a closed one is ignored
     */
    drop(playerName, cardId, source, target, at, promptId) {
        const player = this.getPlayerByName(playerName);

        if (!player || player.isStalePrompt(promptId)) {
            return;
        }

        // Only a drop that plays or discards the card dismisses the prompt, or a drop that does nothing would lose it
        const card = player.getSourceList(source)?.find((card) => card.uuid === cardId);
        if (
            card &&
            !this.manualMode &&
            this.canReselectHandCard(player, card) &&
            ActionWindow.handDropActs(player, card, target)
        ) {
            this.dismissHandCardPrompt();
        }

        if (target === 'under') {
            player.dropUnder(cardId, source, this.findAnyCardInPlayByUuid(at));
            return;
        }

        if (target === 'fight') {
            player.drop(cardId, source, target, this.findAnyCardInPlayByUuid(at));
            return;
        }

        player.drop(
            cardId,
            source,
            target,
            ['left', 'right', 'deploy', 'deploy-left', 'deploy-right', 'upgrade'].includes(at)
                ? at
                : undefined
        );
    }

    /**
     * Tiebreakers after time is called:
     * 1. Each player with 6+ amber forges a key
     * 2. Most keys wins
     * 3. Most amber wins
     * 4. Lowest chains wins
     * 5. Most creatures wins
     * 6. First player wins
     */
    checkTimeWinCondition() {
        // Step 1: Each player who has 6 or more amber forges a key
        for (const player of this.getPlayers()) {
            if (player.amber >= 6) {
                this.addAlert('success', '{0} forges a key after time', player);
                player.amber -= 6;
                player.keys[Object.keys(player.keys).find((key) => !player.keys[key])] = true;
            }
        }

        // Step 2: The player with the most keys forged is the winner
        let potentialWinners = this.getPlayers();
        const maxKeys = Math.max(...potentialWinners.map((p) => p.getForgedKeys()));
        potentialWinners = potentialWinners.filter((p) => p.getForgedKeys() === maxKeys);

        if (potentialWinners.length === 1) {
            this.addMessage('Tiebreaker: {0} wins with the most keys', potentialWinners[0]);
            this.recordWinner(potentialWinners[0], 'keys after time');
            return;
        }

        // Step 3: The player with the most remaining amber wins
        const maxAmber = Math.max(...potentialWinners.map((p) => p.amber));
        potentialWinners = potentialWinners.filter((p) => p.amber === maxAmber);

        if (potentialWinners.length === 1) {
            this.addMessage('Tiebreaker: {0} wins with the most amber', potentialWinners[0]);
            this.recordWinner(potentialWinners[0], 'amber after time');
            return;
        }

        // Step 4: The player with the fewest chains wins
        const minChains = Math.min(...potentialWinners.map((p) => p.chains));
        potentialWinners = potentialWinners.filter((p) => p.chains === minChains);

        if (potentialWinners.length === 1) {
            this.addMessage('Tiebreaker: {0} wins with the fewest chains', potentialWinners[0]);
            this.recordWinner(potentialWinners[0], 'chains after time');
            return;
        }

        // Step 5: The player with the most creatures in play wins
        const maxCreatures = Math.max(...potentialWinners.map((p) => p.creaturesInPlay.length));
        potentialWinners = potentialWinners.filter(
            (p) => p.creaturesInPlay.length === maxCreatures
        );

        if (potentialWinners.length === 1) {
            this.addMessage(
                'Tiebreaker: {0} wins with the most friendly creatures',
                potentialWinners[0]
            );
            this.recordWinner(potentialWinners[0], 'creatures after time');
            return;
        }

        // Step 6: First player wins
        this.addMessage('Tiebreaker: {0} wins as the first player', this.firstPlayer);
        this.recordWinner(this.firstPlayer, 'first player after time');
    }

    /**
     * Check to see if either player has won/lost the game due to keys or time
     */
    checkWinCondition() {
        // Once a winner has been recorded, don't re-fire passive win checks.
        // An explicit concede goes through recordWinner directly and will
        // re-open the post-game menu if the players are continuing past the
        // original win.
        if (this.winner) {
            return;
        }

        for (const player of this.getPlayers()) {
            if (Object.values(player.keys).every((key) => key)) {
                this.recordWinner(player, 'keys');
            }

            if (
                this.useGameTimeLimit &&
                this.timeLimit.isTimeLimitReached &&
                this.finalTurnCompleted &&
                !this.finishedAt
            ) {
                this.checkTimeWinCondition();
            }
        }
    }

    /**
     * Display message declaring victory for one player, and record stats for
     * the game
     * @param {Player} winner
     * @param {String} reason
     */
    recordWinner(winner, reason) {
        if (this.winner) {
            // Game was already won but the players chose to continue. Re-open
            // the post-game menu (without re-recording stats) so they can
            // pick rematch/continue again. The displayed winner reflects the
            // most recent concession even though the recorded winner stays
            // as the original.
            if (this.continuePlaying) {
                this.continuePlaying = false;
                this.queueStep(new GameWonPrompt(this, winner));
            }
            return;
        }

        this.addAlert('success', '{0} has won the game', winner);
        this.setWins(winner.name, winner.wins ? winner.wins + 1 : 1);
        this.winner = winner;
        this.finishedAt = new Date();
        this.winReason = reason;

        this.router.gameWon(this, reason, winner);

        this.queueStep(new GameWonPrompt(this, winner));
    }

    /**
     * Changes a Player variable and displays a message in chat
     * @param {String} playerName
     * @param {String} stat
     * @param {Number} value
     */
    changeStat(playerName, stat, value, info) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        const target = player;

        target[stat] += value;

        if (target[stat] < 0) {
            target[stat] = 0;
        } else {
            this.addAlert(
                info ? 'info' : 'danger',
                '{0} sets {1} to {2} ({3})',
                player,
                stat,
                target[stat],
                (value > 0 ? '+' : '') + value
            );
        }
    }

    changeActiveHouse(playerName, house) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        this.chatCommands.activeHouse(player, ['active-house', house]);
    }

    clickTide(playerName) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        this.pipeline.handleTideClicked(player);
    }

    changeTide(player, level, showMessage = false) {
        switch (level) {
            case Constants.Tide.HIGH: {
                this.highTide = player;
                break;
            }
            case Constants.Tide.LOW: {
                this.highTide = player.opponent;
                break;
            }
            default: {
                this.highTide = null;
            }
        }

        if (showMessage) {
            this.addMessage('{0} changed tide to {1}', player, Constants.Tide.toString(level));
        }
    }

    clickProphecy(playerName, prophecyCardId) {
        const player = this.getPlayerByName(playerName);
        const prophecyCard = player.prophecyCards.find((card) => card.uuid === prophecyCardId);
        if (!player || !prophecyCard) {
            return;
        }

        this.pipeline.handleProphecyClicked(player, prophecyCard);
    }

    modifyKey(playerName, color, forged) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        if (forged) {
            this.chatCommands.unforge(player, ['modify-key', color]);
        } else {
            this.chatCommands.forge(player, ['modify-key', color]);
        }
    }

    /**
     * This function is called by the client every time a player enters a chat message
     * @param {String} playerName
     * @param {String} message
     */
    chat(playerName, message) {
        const player = this.playersAndSpectators[playerName];
        const args = message.split(' ');

        if (!player) {
            return;
        }

        if (!this.isSpectator(player) && this.manualMode) {
            if (this.chatCommands.executeCommand(player, args[0], args)) {
                this.checkGameState(true, player);
                return;
            }
        }

        if (player.user?.chatBanned) {
            player.socket?.send('chatbanned');
            return;
        }

        if (!this.isSpectator(player) || !this.muteSpectators) {
            this.gameChat.addChatMessage('{0} {1}', player, message);
        }
    }

    /**
     * This is called by the client when a player clicks 'Concede'
     * @param {String} playerName
     */
    concede(playerName) {
        const player = this.getPlayerByName(playerName);

        if (!player) {
            return;
        }

        this.addAlert('info', '{0} concedes', player);

        const otherPlayer = this.getOtherPlayer(player);

        if (otherPlayer) {
            this.recordWinner(otherPlayer, 'concede');
        }
    }

    selectDeck(playerName, deck) {
        const player = this.getPlayerByName(playerName);
        if (player) {
            player.selectDeck(deck);
        }
    }

    setWins(playerName, wins) {
        const player = this.getPlayerByName(playerName);
        if (player) {
            player.setWins(wins);
        }
    }

    /**
     * Prompts a player with a multiple choice menu
     * @param {Player} player
     * @param {Object} contextObj - the object which contains the methods that are referenced by the menubuttons
     * @param {Object} properties - see menuprompt
     */
    promptWithMenu(player, contextObj, properties) {
        this.queueStep(new MenuPrompt(this, player, contextObj, properties));
    }

    /**
     * Prompts a player with a multiple choice menu
     * @param {Player} player
     * @param {Object} properties - see handlermenuprompt
     * @param {Object} forcedPlayer - TODO remove this hack when player properly defines the player (active player, instead of context.player)
     *                                all callers need to be reviewed
     */
    promptWithHandlerMenu(player, properties, forcedPlayer) {
        this.queueStep(
            new HandlerMenuPrompt(this, forcedPlayer || this.activePlayer || player, properties)
        );
    }

    /**
     * Prompts a player with a dropdown options menu
     * @param {Player} player
     * @param {Object} properties - see handlermenuprompt
     */
    promptWithOptionsMenu(player, properties) {
        this.queueStep(new OptionsMenuPrompt(this, player, properties));
    }

    /**
     * Prompts a player to click a card
     * @param {Player} player
     * @param {Object} properties - see selectcardprompt
     */
    promptForSelect(player, properties) {
        this.queueStep(new SelectCardPrompt(this, player, properties));
    }

    /**
     * This function is called by the client whenever a player clicks a button
     * in a prompt
     * @param {String} playerName
     * @param {String} arg - arg property of the button clicked
     * @param {String} uuid - unique identifier of the prompt clicked
     * @param {String} method - method property of the button clicked
     * @returns {Boolean} this indicates to the server whether the received input is legal or not
     */
    menuButton(playerName, arg, uuid, method) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return false;
        }

        // check to see if the current step in the pipeline is waiting for input
        return this.pipeline.handleMenuCommand(player, arg, uuid, method);
    }

    /*
     * This function is called by the client when a player clicks an option setting
     * toggle in the settings menu
     * @param {String} playerName
     * @param {String} settingName - the name of the setting being toggled
     * @param {Boolean} toggle - the new setting of the toggle
     * @returns {undefined}
     */
    toggleOptionSetting(playerName, settingName, toggle) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        player.optionSettings[settingName] = toggle;
    }

    toggleManualMode(playerName) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        this.chatCommands.manual(player);
    }

    toggleMuteSpectators(playerName) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        this.chatCommands.muteSpectators(player);
    }

    /*
     * Sets up Player objects, creates allCards, checks each player has a stronghold
     * and starts the game pipeline
     * @returns {undefined}
     */
    initialise() {
        const players = {};

        for (const player of Object.values(this.playersAndSpectators)) {
            if (!player.left) {
                players[player.name] = player;
            }
        }

        this.playersAndSpectators = players;

        if (this.useGameTimeLimit) {
            const timeLimitStartType = 'whenSetupFinished';
            const timeLimitInMinutes = this.gameTimeLimit;
            this.timeLimit.initialiseTimeLimit(timeLimitStartType, timeLimitInMinutes);
        }

        for (const player of this.getPlayers()) {
            player.initialise();
        }

        this.allCards = this.getPlayers().reduce((cards, player) => {
            return cards.concat(player.deck);
        }, []);

        this.pipeline.initialise([
            new SetupPhase(this),
            new SimpleStep(this, () => this.announceTurn()),
            new SimpleStep(this, () => this.beginRound())
        ]);

        this.playStarted = true;
        this.startedAt = new Date();
        this.round = 1;

        for (const player of this.getPlayers().filter((player) => player.role === 'bot')) {
            this.addAlert('info', '{0} is an AI bot, not a person', player);
        }

        this.continue();
    }

    reInitialisePlayers(swap) {
        const players = this.getPlayers();

        //adaptive swap
        if (swap) {
            const [player1, player2] = Object.keys(players);
            if (player2) {
                const deckData = players[player1].deckData;
                const houses = players[player1].houses;
                players[player1].deckData = players[player2].deckData;
                players[player1].houses = players[player2].houses;
                players[player2].houses = houses;
                players[player2].deckData = deckData;
            }
        }

        this.players = players;

        for (const player of this.getPlayers()) {
            player.initialise();
        }

        this.allCards = this.getPlayers().reduce((cards, player) => {
            return cards.concat(player.deck);
        }, []);
    }

    checkForTimeExpired() {
        if (this.timeLimit.isTimeLimitReached && !this.finishedAt) {
            this.playedRoundsAfterTime.push(this.activePlayer);
        }
    }

    /*
     * Adds each of the game's main phases to the pipeline
     * @returns {undefined}
     */
    beginRound() {
        // Check if we should start the final turn instead of a normal round
        if (this.timeIsCalled()) {
            this.queueStep(new FinalTurn(this));
            return;
        }

        // Reset inactivity tracking for the new turn
        this.forcePassAvailable = false;
        this.loopGuard.reset();

        this.raiseEvent(EVENTS.onTurnStart, { player: this.activePlayer });
        this.activePlayer.beginRound();
        this.queueStep(new SimpleStep(this, () => this.finalizeBeginRound(0)));
        this.queueStep(new KeyPhase(this));
        this.queueStep(new HousePhase(this));
        this.queueStep(new MainPhase(this));
        this.queueStep(new ReadyPhase(this));
        this.queueStep(new DrawPhase(this));
        this.queueStep(new SimpleStep(this, () => this.raiseEndRoundEvent()));
        this.queueStep(new SimpleStep(this, () => this.beginRound()));
    }

    /**
     * Check if the final turn (partial turn for first player after time) should start.
     * This happens after both players have completed their post-time turns.
     */
    timeIsCalled() {
        return (
            this.useGameTimeLimit &&
            this.timeLimit.isTimeLimitReached &&
            this.playedRoundsAfterTime.length >= this.getPlayers().length &&
            !this.finalTurnCompleted &&
            !this.finishedAt
        );
    }

    /*
     * Raises `onFinalizeBeginRound` events in a loop until the finalization
     * phase coalesces (i.e., nothing changes after the event is raised).
     * This allows effects that can loop arbitrarily during the beginning of
     * a round.
     */
    finalizeBeginRound(count) {
        if (count >= 100) {
            // Infinite loop protection.
            return;
        }
        this.raiseEvent(
            EVENTS.onFinalizeBeginRound,
            { player: this.activePlayer, somethingChanged: false },
            (event) => {
                if (event.somethingChanged) {
                    this.queueStep(new SimpleStep(this, () => this.finalizeBeginRound(count + 1)));
                }
            }
        );
    }

    /*
     * Adds a step to the pipeline queue
     * @param {BaseStep} step
     * @returns {undefined}
     */
    queueStep(step) {
        this.pipeline.queueStep(step);
        return step;
    }

    /*
     * Creates a step which calls a handler function
     * @param {Function} handler - () => undefined
     * @returns {undefined}
     */
    queueSimpleStep(handler) {
        this.pipeline.queueStep(new SimpleStep(this, handler));
    }

    /*
     * Resolves a card ability or ring effect
     * @param {AbilityContext} context - see AbilityContext
     * @returns {undefined}
     */
    resolveAbility(context) {
        this.raiseEvent(EVENTS.onResolveAbility, { context }, () => {
            this.queueStep(new AbilityResolver(this, context));
        });
    }

    openSimultaneousEffectWindow(choices) {
        const window = new SimultaneousEffectWindow(this);
        for (const choice of choices) {
            window.addChoice(choice);
        }
        this.queueStep(window);
    }

    /**
     * Returns a new {@link Event} that’s not explicitly tied to an action.
     *
     * @param {EventName} eventName
     */
    getEvent(eventName, params, handler) {
        return new Event(eventName, params, handler);
    }

    /**
     * Creates a game Event, and opens a window for it.
     * @param {EventName} eventName
     * @param {Object} params - parameters for this event
     * @param {Function} handler - (Event + params) => undefined
     * @returns {Event} - this allows the caller to track Event.resolved and
     * tell whether or not the handler resolved successfully
     */
    raiseEvent(eventName, params = {}, handler = () => true) {
        const event = this.getEvent(eventName, params, handler);
        this.openEventWindow([event]);
        return event;
    }

    /**
     * Creates a game Event and `emit`s it to all our event listeners.
     *
     * @param {EventName} eventName
     * @param {Object} params - parameters for this event
     */
    emitEvent(eventName, params = {}) {
        const event = this.getEvent(eventName, params);
        this.emit(event.name, event);
    }

    /**
     * Creates an EventWindow which will open windows for each kind of triggered
     * ability which can respond any passed events, and execute their handlers.
     * @param event
     * @returns {EventWindow}
     */
    openEventWindow(event) {
        if (Array.isArray(event)) {
            if (event.length === 0) {
                return;
            } else if (event.length > 1) {
                for (const e of event.slice(1)) {
                    event[0].addChildEvent(e);
                }
            }

            return this.queueStep(new EventWindow(this, event[0]));
        }

        return this.queueStep(new EventWindow(this, event));
    }

    /**
     * Checks whether a game action can be performed on a card or an array of
     * cards, and performs it on all legal targets.
     * @param {AbilityContext} context
     * @param {Object} actions - Object with { actionName: targets }
     * @returns {Event[]} - TODO: Change this?
     */
    applyGameAction(context, actions) {
        if (!context) {
            context = this.getFrameworkContext();
        }

        const actionPairs = Object.entries(actions);
        const events = actionPairs.reduce((array, [action, cards]) => {
            const gameAction = GameActions[action]();
            gameAction.setTarget(cards);
            return array.concat(gameAction.getEventArray(context));
        }, []);
        if (events.length > 0) {
            this.openEventWindow(events);
        }

        return events;
    }

    getFrameworkContext(player = null) {
        return new AbilityContext({ game: this, player: player });
    }

    /**
     * Changes the controller of a card in play to the passed player, and cleans
     * all the related stuff up
     * @param {Player} player
     * @param card
     */
    takeControl(player, card, modifiedByPlayer) {
        if (card.controller === player || !card.allowGameAction('takeControl')) {
            return;
        }

        card.controller.removeCardFromPile(card);
        card.controller = player;

        if (card.anyEffect('takeControlPlacement')) {
            const placement = card.mostRecentEffect('takeControlPlacement');
            this.effectEngine.unapplyAndRemove(
                (effect) =>
                    effect.effect.type === 'takeControlPlacement' && effect.targets.includes(card)
            );
            if (typeof placement === 'number') {
                this.finalizeTakeControl(player, card, undefined, placement);
            } else if (placement === 'left') {
                this.finalizeTakeControl(player, card, true);
            } else {
                this.finalizeTakeControl(player, card);
            }
        } else if (card.type === 'creature' && player.creaturesInPlay.length > 0) {
            const handlers = [
                () => this.finalizeTakeControl(player, card, true), // left
                () => this.finalizeTakeControl(player, card) // right
            ];
            this.promptWithHandlerMenu(
                modifiedByPlayer || this.activePlayer,
                {
                    activePromptTitle: {
                        text: 'Choose which flank {{card}} should be placed on',
                        values: { card: card.name }
                    },
                    source: card,
                    choices: ['Left', 'Right'],
                    handlers: handlers
                },
                modifiedByPlayer
            );
        } else {
            this.finalizeTakeControl(player, card);
        }
    }

    finalizeTakeControl(player, card, left = false, position = -1) {
        if (position >= 0) {
            if (player.cardsInPlay.length >= position) {
                player.cardsInPlay.splice(position, 0, card);
            }
        } else if (left) {
            player.cardsInPlay.unshift(card);
        } else {
            player.cardsInPlay.push(card);
        }
        card.updateEffectContexts();
        this.raiseEvent(EVENTS.onTakeControl, { player, card });
    }

    watch(socketId, user) {
        if (!this.allowSpectators && !user.permissions.canManageGames) {
            return false;
        }

        this.playersAndSpectators[user.username] = new Spectator(socketId, user);
        this.addAlert(
            'info',
            '{0} has joined the game as a spectator',
            this.playersAndSpectators[user.username]
        );

        return true;
    }

    join(socketId, user) {
        if (this.started || this.getPlayers().length === 2) {
            return false;
        }

        this.playersAndSpectators[user.username] = new Player(
            socketId,
            user,
            this.owner === user.username,
            this
        );

        return true;
    }

    // Kept a long while when everyone is disconnected, as one fault can take every player out at once
    isEmpty() {
        return Object.values(this.playersAndSpectators).every((player) => {
            if (player.left || player.id === 'TBA') {
                return true;
            }

            if (!player.disconnectedAt) {
                return false;
            }

            return Date.now() - player.disconnectedAt.getTime() > abandonedAfter;
        });
    }

    leave(playerName) {
        const player = this.playersAndSpectators[playerName];

        if (!player) {
            return;
        }

        this.addAlert('info', '{0} has left the game', player);

        this.jsonForUsers[player.name] = undefined;

        if (this.isSpectator(player) || !this.started) {
            delete this.playersAndSpectators[playerName];
        } else {
            player.left = true;

            if (!this.finishedAt) {
                this.finishedAt = new Date();
            }
        }
    }

    disconnect(playerName) {
        const player = this.playersAndSpectators[playerName];

        if (!player) {
            return;
        }

        this.jsonForUsers[player.name] = undefined;

        if (this.isSpectator(player)) {
            this.addAlert('info', '{0} has disconnected.', player);

            delete this.playersAndSpectators[playerName];
        } else {
            player.disconnectedAt = new Date();
        }

        player.socket = undefined;
    }

    /**
     * Tells the table a player has gone, once they have been away since `since`, so a brief drop goes unremarked
     * @returns {Boolean} true if the alert was added
     */
    announceDisconnect(playerName, since) {
        const player = this.getPlayerByName(playerName);
        if (!player || player.left || !since || player.disconnectedAt !== since) {
            return false;
        }

        const opponent = this.getPlayers().find((p) => p !== player);
        this.addAlert(
            'info',
            '{0} has disconnected. {1} may wait for them to reconnect, or leave without a result.',
            player,
            opponent
        );
        player.disconnectAnnounced = true;

        return true;
    }

    /**
     * @param {'same'|'swap'|'change'} mode 'same' replays with the same decks
     * on the same sides; 'swap' replays with the decks swapped between
     * players; 'change' lets each player pick a different deck.
     */
    rematch(mode = 'same') {
        if (!this.finishedAt) {
            this.finishedAt = new Date();
            this.winReason = 'rematch';
        }

        if (mode === 'change') {
            this.swap = false;
            this.router.rematchWithNewDecks(this);
            return;
        }

        if (mode === 'swap') {
            this.swap = !this.swap;
        }

        this.router.rematch(this);
    }

    timeExpired() {
        this.emit('onTimeExpired');
    }

    failedConnect(playerName) {
        const player = this.playersAndSpectators[playerName];

        if (!player) {
            return;
        }

        if (this.isSpectator(player) || !this.started) {
            delete this.playersAndSpectators[playerName];
        } else if (!player.socket && !player.disconnectedAt) {
            // A player that cannot reach the game may yet do so, so the game is not finished
            this.addAlert('warning', '{0} has failed to connect to the game', player);

            player.disconnectedAt = new Date();
        }
    }

    reconnect(socket, playerName) {
        const player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        player.id = socket.id;
        player.socket = socket;
        player.disconnectedAt = undefined;
        // Coming back takes back only a claim earned by being away, not one earned by idling
        if (this.findAbandonment() !== player) {
            this.clearAbandonment(player);
        }

        this.jsonForUsers[player.name] = undefined;

        if (player.disconnectAnnounced) {
            player.disconnectAnnounced = false;
            this.addAlert('info', '{0} has reconnected', player);
        }
    }

    checkGameState(hasChanged = false, modifiedByPlayer) {
        // check for a game state change (recalculating conflict skill if necessary)
        if (this.effectEngine.checkEffects(hasChanged) || hasChanged) {
            this.checkWinCondition();
            // if the state has changed, check for:
            let modifiedControl = false;
            const allPlayers = this.getPlayers();
            for (const player of allPlayers) {
                for (const card of [...player.cardsInPlay]) {
                    const newController = card.getModifiedController();
                    if (newController !== player && allPlayers.includes(newController)) {
                        this.takeControl(newController, card, modifiedByPlayer);
                        modifiedControl = true;
                    }
                }
            }

            if (modifiedControl) {
                return;
            }

            // destroy any creatures who have damage greater than equal to their power
            const destructionWindow =
                this.currentDestructionWindow ?? this.closingDestructionWindow;
            const creaturesToDestroy = this.creaturesInPlay.filter((card) => {
                if (
                    card.type !== 'creature' ||
                    (card.power > 0 && card.damage < card.power) ||
                    card.moribund
                ) {
                    return false;
                }

                if (destructionWindow?.isDestroying(card)) {
                    destructionWindow.deferGameStateCheck();
                    return false;
                }

                return true;
            });
            if (creaturesToDestroy.length > 0) {
                this.actions.destroy().resolve(creaturesToDestroy, this.getFrameworkContext());
            }

            for (const card of this.creaturesInPlay) {
                card.removeToken('armor');
                if (card.armorTotal - card.armorUsed > 0) {
                    card.addToken('armor', card.armorTotal - card.armorUsed);
                }
            }

            // any terminal conditions which have met their condition
            this.effectEngine.checkTerminalConditions();
        }
    }

    getEffectSource(context) {
        if (!context || !context.source) {
            return null;
        }
        const generatingEffect = this.effectEngine.effects.find(
            (effect) => effect.effect.getValue(context.source) === context.ability
        );
        return generatingEffect ? generatingEffect.source : null;
    }

    checkDelayedEffects(events) {
        if (events.length > 0) {
            // check for any delayed effects which need to fire
            this.effectEngine.checkDelayedEffects(events);
        }
    }

    raiseEndRoundEvent() {
        this.loopGuard.reset();
        this.raiseEvent(EVENTS.onTurnEnd, { player: this.activePlayer }, () => {
            this.endRound();
        });
    }

    /**
     * Game command: the waiting player forces the idle player's turn to end.
     */
    forcePass(playerName) {
        if (!this.forcePassAvailable) {
            return;
        }

        const player = this.getPlayerByName(playerName);
        if (!player || player === this.activePlayer) {
            return;
        }

        // Re-verify the active player is actually inactive right now
        const threshold = this.activePlayer.forcePassCount > 0 ? 0 : this.inactivityThresholdMs;
        if (!this.isIdle(this.activePlayer, threshold)) {
            this.forcePassAvailable = false;
            this.activePlayer.inactive = false;
            return;
        }

        this.addAlert(
            'warning',
            '{0} forces {1} to pass their turn due to inactivity.',
            player,
            this.activePlayer
        );

        this.activePlayer.forcePassCount++;
        this.forcePassAvailable = false;

        // Clear all remaining steps in the pipeline (cancels prompts a la manual mode)
        this.pipeline.pipeline = [];
        this.pipeline.queue = [];

        // Set pipeline directly to avoid ordering issues with queueStep
        this.pipeline.initialise([
            new SimpleStep(this, () => this.raiseEndRoundEvent()),
            new SimpleStep(this, () => this.beginRound())
        ]);
    }

    endRound() {
        if (this.activePlayer.canForgeKey()) {
            this.addAlert('success', '{0} declares Check!', this.activePlayer);
        }

        this.activePlayer.endRound();
        this.cardNamesPlayedOrUsed = [];
        this.cardsUsed = [];
        this.omegaCard = null;
        this.cardsPlayed = [];
        this.cardsDiscarded = [];
        this.effectsUsed = [];
        this.resetThingsThisPhase();

        for (const card of this.cardsInPlay) {
            card.endRound();
        }

        this.activePlayer.activeHouse = null;

        if (this.activePlayer.opponent && !this.activePlayer.anyEffect('anotherTurn')) {
            this.activePlayer = this.activePlayer.opponent;
        }

        const playerResources = this.getPlayers()
            .map((player) => `${player.name}: ${player.amber} amber (${this.playerKeys(player)})`)
            .join(' ');

        this.addAlert('endofturn', `End of turn ${this.round}`);

        if (
            !this.activePlayer.opponent ||
            this.activePlayer.turn === this.activePlayer.opponent.turn
        ) {
            this.round++;
        }

        this.addMessage(playerResources);
        this.announceTurn();
        this.checkForTimeExpired();
    }

    announceTurn() {
        this.addAlert('startofturn', `Turn ${this.round} - {0}`, this.activePlayer);
    }

    playerKeys(player) {
        const length = Object.values(player.keys).filter((forged) => forged).length;
        return length === 1 ? '1 key' : `${length} keys`;
    }

    isKeyForged(color) {
        return this.getPlayers().some((player) => player.keys[color]);
    }

    get cardsInPlay() {
        return this.getPlayers().reduce((array, player) => array.concat(player.cardsInPlay), []);
    }

    get activeProphecies() {
        return this.getPlayers().reduce(
            (array, player) => array.concat(player.activeProphecies),
            []
        );
    }

    get creaturesInPlay() {
        return this.cardsInPlay.filter((card) => card.type === 'creature');
    }

    /**
     * Return all houses in play.
     *
     * @param {Array} cards - which cards to consider. Default are all cards.
     * @param {boolean} upgrade - if upgrades should be counted. Default is false.
     * @param {function} filter - an extra filter to apply to the card.
     */
    getHousesInPlay(cards = this.cardsInPlay, upgrade = false, filter = null) {
        return Constants.Houses.filter((house) =>
            cards.some(
                (card) =>
                    ((!filter || filter(card)) && card.hasHouse(house)) ||
                    (upgrade &&
                        card.upgrades &&
                        card.upgrades.some(
                            (upgrade) => (!filter || filter(upgrade)) && upgrade.hasHouse(house)
                        ))
            )
        );
    }

    firstThingThisPhase() {
        return (
            this.cardsDiscardedThisPhase.length === 0 &&
            this.cardsUsedThisPhase.length === 0 &&
            this.cardsPlayedThisPhase.length === 0 &&
            this.effectsUsedThisPhase.length === 0
        );
    }

    resetThingsThisPhase() {
        this.effectsUsedThisPhase = [];
        this.cardsDiscardedThisPhase = [];
        this.cardsPlayedThisPhase = [];
        this.cardsUsedThisPhase = [];
        this.propheciesActivatedThisPhase = [];
        this.gainsTextBoxSourcesThisPhase = [];
    }

    effectUsed(card) {
        this.effectsUsed.push(card);
        this.effectsUsedThisPhase.push(card);
    }

    refundPlayAllowance(context) {
        const effect = context.playAllowanceUsed;
        if (effect) {
            this.effectsUsed = this.effectsUsed.filter((used) => used !== effect);
            this.effectsUsedThisPhase = this.effectsUsedThisPhase.filter((used) => used !== effect);
            context.playAllowanceUsed = undefined;
        }
    }

    cardDiscarded(card) {
        this.cardsDiscarded.push(card);
        this.cardsDiscardedThisPhase.push(card);
    }

    cardPlayed(card) {
        this.cardsPlayed.push(card);
        // Some cards depend on the type of the player card, which may have changed after it was played.
        this.cardsPlayedThisPhase.push(card.createSnapshot());
        this.cardNamesPlayedOrUsed.push(card.name);
    }

    cardUsed(card) {
        this.cardsUsed.push(card);
        this.cardsUsedThisPhase.push(card);
        this.cardNamesPlayedOrUsed.push(card.name);
    }

    prophecyActivated(prophecyCard) {
        this.propheciesActivated.push(prophecyCard);
        this.propheciesActivatedThisPhase.push(prophecyCard);
    }

    prophecyActivationCancelled(prophecyCard) {
        this.propheciesActivated = this.propheciesActivated.filter((card) => card !== prophecyCard);
        this.propheciesActivatedThisPhase = this.propheciesActivatedThisPhase.filter(
            (card) => card !== prophecyCard
        );
    }

    continue() {
        this.pipeline.continue();

        // A player force-passed before is idle as soon as the game waits on them, which is known only once the
        // pipeline has set its prompts, so the opponent gets the button without waiting for the next sweep
        if (this.activePlayer?.forcePassCount > 0) {
            this.checkInactivity();
        }
    }

    /*
     * This information is all logged when a game is won
     */
    getSaveState() {
        const players = this.getPlayers().map((player) => {
            return {
                deck: player.deckData.identity,
                // Alliance and standalone decks aren't single Master Vault decks, so they get no deck record
                deckUuid:
                    player.deckData.isAlliance || player.deckData.isStandalone
                        ? undefined
                        : player.deckData.uuid,
                houses: player.houses,
                keys: player.keys,
                name: player.name,
                stats: this.stats.getPlayerStats(player),
                turn: player.turn,
                wins: player.wins
            };
        });

        const spectators = this.getSpectators().map((spectator) => {
            return {
                id: spectator.id,
                lobbyId: spectator.lobbyId,
                name: spectator.name
            };
        });

        return {
            adaptive: this.adaptive,
            challonge: this.challonge,
            finishedAt: this.finishedAt,
            gameFormat: this.gameFormat,
            gameId: this.id,
            gamePrivate: this.gamePrivate,
            gameType: this.gameType,
            id: this.savedGameId,
            players: players,
            previousWinner: this.previousWinner,
            startedAt: this.startedAt,
            swap: this.swap,
            winReason: this.winReason,
            winner: this.winner ? this.winner.name : undefined,
            spectators: spectators
        };
    }

    /**
     * Kept so the board can show who fought whom
     * @param {import('./Card')} attacker
     * @param {import('./Card')} defender
     */
    recordFight(attacker, defender) {
        this.fightCount++;
        this.recentFights = [
            ...this.recentFights,
            { id: this.fightCount, attacker: attacker.uuid, defender: defender.uuid }
        ].slice(-3);
    }

    /*
     * This information is sent to the client
     */
    getState(activePlayerName) {
        const activePlayer =
            this.playersAndSpectators[activePlayerName] || new AnonymousSpectator();
        const playerState = {};

        if (this.started) {
            for (const player of this.getPlayers()) {
                playerState[player.name] = player.getState(activePlayer);
            }

            this.timeLimit.checkForTimeLimitReached();

            return {
                abandonedBy:
                    this.abandonedBy && this.findAbandonment()?.name === this.abandonedBy
                        ? this.abandonedBy
                        : undefined,
                adaptive: this.adaptive,
                cancelPromptUsed: this.cancelPromptUsed,
                challonge: this.challonge,
                currentPhase: this.currentPhase,
                finishedAt: this.finishedAt,
                fights: this.recentFights,
                forcePassAvailable: this.forcePassAvailable,
                gameFormat: this.gameFormat,
                gamePrivate: this.gamePrivate,
                gameTimeLimitStarted: this.timeLimit.timeLimitStarted,
                gameTimeLimitStartedAt: this.timeLimit.timeLimitStartedAt,
                gameTimeLimitTime: this.timeLimit.timeLimitInMinutes,
                hideDeckLists: this.hideDeckLists,
                id: this.id,
                manualMode: this.manualMode,
                messages: this.gameChat.messages,
                muteSpectators: this.muteSpectators,
                name: this.name,
                owner: this.owner,
                players: playerState,
                previousWinner: this.previousWinner,
                scenario: this.scenario,
                showHand: this.showHand,
                spectators: this.getSpectators().map((spectator) => {
                    return {
                        id: spectator.id,
                        name: spectator.name
                    };
                }),
                started: this.started,
                startedAt: this.startedAt,
                swap: this.swap,
                useGameTimeLimit: this.useGameTimeLimit,
                winReason: this.winReason,
                winner: this.winner ? this.winner.name : undefined
            };
        }

        return this.getSummary(activePlayerName);
    }

    getSummary(activePlayerName, options = {}) {
        const playerSummaries = {};

        for (const player of this.getPlayers()) {
            let deck = undefined;
            if (player.left) {
                continue;
            }

            if (activePlayerName === player.name && player.deck) {
                deck = { name: player.deck.name, selected: player.deck.selected };
            } else if (player.deck) {
                deck = { selected: player.deck.selected };
            } else {
                deck = {};
            }

            playerSummaries[player.name] = {
                deck: deck,
                emailHash: player.emailHash,
                faction: '',
                id: player.id,
                left: player.left,
                lobbyId: player.lobbyId,
                name: player.name,
                owner: player.owner,
                user: options.fullData && player.user,
                wins: player.wins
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
            manualMode: this.manualMode,
            messages: this.gameChat.messages,
            muteSpectators: this.muteSpectators,
            name: this.name,
            owner: this.owner,
            players: playerSummaries,
            scenario: this.scenario,
            showHand: this.showHand,
            spectators: this.getSpectators().map((spectator) => {
                return {
                    id: spectator.id,
                    lobbyId: spectator.lobbyId,
                    name: spectator.name
                };
            }),
            started: this.started,
            startedAt: this.startedAt,
            swap: this.swap,
            useGameTimeLimit: this.useGameTimeLimit,
            winner: this.winner ? this.winner.name : undefined
        };
    }
}

module.exports = Game;
