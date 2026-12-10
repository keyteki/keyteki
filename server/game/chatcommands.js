const Constants = require('../constants.js');
const GameActions = require('./GameActions');
const ManualModePrompt = require('./gamesteps/ManualModePrompt');
const Deck = require('./deck');
const RematchPrompt = require('./gamesteps/RematchPrompt');
const ManualKeyForgePrompt = require('./gamesteps/ManualKeyForgePrompt.js');
const chatCommands = require('./chatCommands.json');

class ChatCommands {
    constructor(game) {
        this.game = game;
        this.commands = {
            '/active-house': this.activeHouse,
            '/add-card': this.addCard,
            '/cancel-prompt': this.cancelPrompt,
            '/discard-top-of-deck': this.discardtopofdeck,
            '/discard': this.discard,
            '/discardtopofdeck': this.discardtopofdeck,
            '/disconnectme': this.disconnectMe,
            '/draw': this.draw,
            '/first-player': this.firstPlayer,
            '/forge': this.forge,
            '/help': this.help,
            '/manual': this.manual,
            '/modify-clock': this.modifyClock,
            '/mulligan': this.mulligan,
            '/mute-spectators': this.muteSpectators,
            '/rematch': this.rematch,
            '/rematch-swap-decks': this.rematchSwap,
            '/rematch-change-decks': this.rematchChange,
            '/reveal-hand': this.revealHand,
            '/shuffle': this.shuffle,
            '/start-clocks': this.startClocks,
            '/stop-clocks': this.stopClocks,
            '/tide': this.changeTide,
            '/token-creature': this.tokenCreature,
            '/token': this.setToken,
            '/unforge': this.unforge
        };
        this.tokens = ['amber', 'damage', 'enrage', 'power', 'stun', 'ward'];
        this.houses = [...Constants.Houses, 'none'];
    }

    executeCommand(player, command, args) {
        if (!player || !this.commands[command]) {
            return false;
        }

        return this.commands[command].call(this, player, args) !== false;
    }

    addCard(player, args) {
        let location = 'hand';

        switch (args[1]) {
            case 'hand':
                location = 'hand';
                args = args.slice(1);

                break;
            case 'deck':
                location = 'deck';
                args = args.slice(1);

                break;
        }

        const cardName = args.slice(1).join(' ').toLowerCase();
        let card = this.game.cardData[cardName];
        if (!card) {
            card = Object.values(this.game.cardData).find((c) => c.name.toLowerCase() === cardName);
        }

        if (!card) {
            return false;
        }

        const deck = new Deck();
        const preparedCard = deck.createCard(player, card);
        if (!preparedCard) {
            return false;
        }

        preparedCard.setupAbilities();
        preparedCard.applyAnyLocationPersistentEffects();

        player.moveCard(preparedCard, location);

        this.game.allCards.push(preparedCard);

        this.game.addAlert(
            'danger',
            '{0} uses the /add-card command to add {1} to their {2}',
            player,
            preparedCard,
            location
        );

        return true;
    }

    changeTide(player, args) {
        const level = args[1];
        if (!level || !Constants.Tide[level.toUpperCase()]) {
            return false;
        }

        this.game.addAlert('danger', '{0} is changing the tide', player);
        this.game.changeTide(player, Constants.Tide[level.toUpperCase()], true);
    }

    forge(player, args) {
        if (Object.values(player.keys).every((key) => key)) {
            return false;
        }

        const color = args[1]
            ? args[1]
            : Object.keys(player.keys).filter((key) => !player.keys[key])[0];

        if (player.keys[color] !== false) {
            return false;
        }

        this.game.addAlert('danger', '{0} is attempting to forge the {1} key', player, color);
        this.game.queueStep(new ManualKeyForgePrompt(this.game, player, color));

        return true;
    }

    unforge(player, args) {
        if (Object.values(player.keys).every((key) => !key)) {
            return false;
        }

        const color = args[1]
            ? args[1]
            : Object.keys(player.keys).filter((key) => player.keys[key])[0];

        if (player.keys[color] !== true) {
            return false;
        }

        this.game.addAlert('danger', '{0} unforges the {1}', player, `unforgedkey${color}`);
        player.keys[color] = false;
        const forgedKeyIndex = player.keysForgedThisRound.findIndex((key) => key === color);
        if (forgedKeyIndex !== -1) {
            player.keysForgedThisRound.splice(forgedKeyIndex, 1);
        }

        return true;
    }

    activeHouse(player, args) {
        const house = args[1];
        if (!house) {
            return false;
        } else if (!player.activeHouse) {
            this.game.addMessage(
                '{0} attempted to change their active house with /active-house, but they cannot have an active house currently',
                player,
                house
            );
            return false;
        } else if (!this.houses.includes(house.toLowerCase())) {
            this.game.addMessage(
                '{0} attempted to change their active house with /active-house, but {1} is not a valid house',
                player,
                house
            );
            return false;
        }

        this.game.addAlert(
            'danger',
            '{0} manually changed their active house to {1}',
            player,
            house
        );
        player.activeHouse = house.toLowerCase();
        return true;
    }

    startClocks(player) {
        this.game.addAlert('danger', '{0} restarts the timers', player);
        for (const p of this.game.getPlayers()) {
            p.clock.restart();
        }
    }

    stopClocks(player) {
        this.game.addAlert('danger', '{0} stops the timers', player);
        for (const p of this.game.getPlayers()) {
            p.clock.pause();
        }
    }

    modifyClock(player, args) {
        const num = this.getNumberOrDefault(args[1], 60);
        this.game.addAlert('danger', '{0} adds {1} seconds to their clock', player, num);
        player.clock.modify(num);
    }

    draw(player, args) {
        const num = this.getNumberOrDefault(args[1], 1);
        if (num === 0) {
            return false;
        }
        this.game.addAlert('danger', '{0} draws {1} cards to their hand', player, num);
        player.drawCardsToHand(num);
        return true;
    }

    discard(player, args) {
        const num = this.getNumberOrDefault(args[1], 1);
        this.game.addAlert(
            'danger',
            '{0} discard{2} {1} card{2} at random',
            player,
            num,
            num > 1 ? 's' : ''
        );
        GameActions.discardAtRandom({ amount: num }).resolve(
            player,
            this.game.getFrameworkContext()
        );
    }

    discardtopofdeck(player, args) {
        const num = this.getNumberOrDefault(args[1], 1);
        this.game.addAlert(
            'danger',
            '{0} discards {1} card{2} from top of their deck',
            player,
            num,
            num > 1 ? 's' : ''
        );
        GameActions.discardTopOfDeck({ amount: num }).resolve(
            player,
            this.game.getFrameworkContext()
        );
    }

    shuffle(player) {
        this.game.addAlert('danger', '{0} shuffles their deck', player);
        player.shuffleDeck();
    }

    revealHand(player) {
        this.game.addAlert(
            'danger',
            '{0} reveals their hand: {1}',
            player,
            player.hand.length ? player.hand : 'nothing'
        );
    }

    help(player) {
        this.game.addAlert('info', '{0} requests the manual mode command list:', player);
        for (const entry of chatCommands) {
            this.game.addAlert('info', `${entry.usage} - ${entry.description}`);
        }
    }

    mulligan(player) {
        this.game.addAlert('danger', '{0} mulligans their hand', player);
        player.takeMulligan();
    }

    cancelPrompt(player) {
        this.game.addAlert('danger', '{0} skips the current step.', player);
        this.game.pipeline.cancelStep();
        this.game.cancelPromptUsed = true;
    }

    setToken(player, args) {
        const token = args[1];
        const num = this.getNumberOrDefault(args[2], 1);

        if (!this.isValidToken(token)) {
            return false;
        }

        this.game.promptForSelect(player, {
            activePromptTitle: 'Select a card',
            waitingPromptTitle: 'Waiting for opponent to set token',
            cardCondition: (card) => card.location === 'play area' && card.controller === player,
            onSelect: (p, card) => {
                const numTokens = card.tokens[token] || 0;
                card.addToken(token, num - numTokens);
                this.game.addAlert(
                    'danger',
                    '{0} uses the /token command to set the {1} token count of {2} to {3}',
                    p,
                    token,
                    card,
                    num - numTokens
                );
                return true;
            }
        });

        return true;
    }

    disconnectMe(player) {
        player.socket.disconnect();
    }

    manual(player) {
        if (this.game.manualMode) {
            this.game.manualMode = false;
            this.game.addAlert('danger', '{0} switches manual mode off', player);
        } else if (this.game.lastManualMode !== player) {
            this.game.addAlert('danger', '{0} is attempting to switch manual mode on', player);
            this.game.lastManualMode = player;
            this.game.queueStep(new ManualModePrompt(this.game, player));
        }
    }

    tokenCreature(player) {
        if (!this.game.manualMode) {
            return false;
        }

        if (!player.tokenCard) {
            this.game.addAlert(
                'danger',
                '{0} attempted to create a token creature but their deck does not have a token card',
                player
            );
            return false;
        }

        if (player.deck.length === 0) {
            this.game.addAlert(
                'danger',
                '{0} attempted to create a token creature but their deck is empty',
                player
            );
            return false;
        }

        const card = player.deck[0];
        this.game.addAlert(
            'danger',
            '{0} uses /token-creature to put into play a {1} with the top card of their deck',
            player,
            player.tokenCard
        );

        GameActions.makeTokenCreature({ deploy: true }).resolve(
            card,
            this.game.getFrameworkContext(player)
        );

        return true;
    }

    muteSpectators(player) {
        this.game.muteSpectators = !this.game.muteSpectators;

        this.game.addAlert(
            'warning',
            '{0} {1}mutes spectators',
            player,
            this.game.muteSpectators ? '' : 'un'
        );
    }

    getNumberOrDefault(string, defaultNumber) {
        let num = parseInt(string);

        if (isNaN(num)) {
            num = defaultNumber;
        }

        if (num < 0) {
            num = defaultNumber;
        }

        return num;
    }

    isValidToken(token) {
        if (!token) {
            return false;
        }

        const lowerToken = token.toLowerCase();

        return this.tokens.includes(lowerToken);
    }

    rematch(player) {
        this.queueRematch(player, 'same');
    }

    rematchSwap(player) {
        this.queueRematch(player, 'swap');
    }

    rematchChange(player) {
        this.queueRematch(player, 'change');
    }

    queueRematch(player, mode) {
        const opponentLeft = this.game.getPlayers().some((other) => other !== player && other.left);
        if (opponentLeft) {
            this.game.addAlert(
                'warning',
                '{0} tried to start a rematch, but their opponent has left the game.',
                player
            );
            return;
        }

        if (mode === 'swap' && this.game.gameFormat === 'adaptive-bo1') {
            this.game.addAlert(
                'warning',
                '{0} cannot start a swap-decks rematch in adaptive: the format manages deck assignment itself.',
                player
            );
            return;
        }

        if (this.game.finishedAt) {
            this.game.addAlert('info', '{0} is requesting a rematch', player);
        } else {
            this.game.addAlert(
                'danger',
                '{0} is requesting a rematch.  The current game is not finished',
                player
            );
        }

        this.game.queueStep(new RematchPrompt(this.game, player, mode));
    }

    firstPlayer(player, args) {
        const firstPlayerName = args[1];
        if (this.game.startingHandsDrawn) {
            this.game.addAlert('danger', 'Cannot change first player at this stage of the game');
            return;
        }

        const players = this.game.getPlayers();

        for (const p of players) {
            if (p.name === firstPlayerName) {
                this.game.activePlayer = p;
                this.game.addAlert('info', '{0} changed first player to {1}', player, p);
                return;
            }
        }
        this.game.addAlert(
            'danger',
            'Cannot change first player: player {0} does not exist',
            firstPlayerName
        );
    }
}

module.exports = ChatCommands;
