const AllPlayerPrompt = require('../allplayerprompt');
const ChainBiddingPrompt = require('./ChainBiddingPrompt');
const _ = require('underscore');

class AdaptiveDeckSelectionPrompt extends AllPlayerPrompt {
    constructor(game) {
        super(game);
        this.gameFormat = game.gameFormat;
        this.adaptive = game.adaptive;
        this.clickedButton = {};
        this.players = game.getPlayers();
        if (this.gameFormat === 'adaptive-bo1') {
            this.firstDeck();
        }
    }

    completionCondition(player) {
        return (
            !(this.game.gameFormat === 'adaptive-bo1') ||
            !!this.clickedButton[player.name] ||
            this.players.length < 2
        );
    }

    activePrompt() {
        return {
            promptTitle: 'Deck Selection',
            menuTitle: 'Choose the deck to bid on',
            buttons: this.players.map((player) => ({
                arg: player.deckData.uuid,
                text: player.deckData.name
            }))
        };
    }

    waitingPrompt() {
        return { menuTitle: 'Waiting for opponent to choose to continue' };
    }

    menuCommand(player, arg) {
        const otherPlayer = this.game.getOtherPlayer(player);
        const deck = arg === player.deckData.uuid ? player.deckData : otherPlayer.deckData;
        const selection = {
            player: player.name,
            deckName: deck.name,
            uuid: deck.uuid,
            owner: deck.username
        };

        this.adaptive.selection.push(selection);

        this.clickedButton[player.name] = true;
        return true;
    }

    onCompleted() {
        const [player1, player2] = this.game.adaptive.selection;

        if (!player1 || !player2) {
            return;
        }

        if (player1.uuid === player2.uuid) {
            const link = {
                link: 'https://www.keyforgegame.com/deck-details/' + player1.uuid,
                argType: 'link',
                label: player1.deckName
            };

            this.game.addMessage(
                'Both players have selected {0}. Bidding will start at 0 chains by {1}',
                link,
                player1.owner
            );
            this.game.queueStep(new ChainBiddingPrompt(this.game, player1));
        } else {
            this.players.forEach((player) => {
                const deck =
                    player1.owner !== player1.player
                        ? this.game.getOtherPlayer(player).deckData
                        : player.deckData;
                const link = {
                    link: 'https://www.keyforgegame.com/deck-details/' + deck.uuid,
                    argType: 'link',
                    label: deck.name
                };
                this.game.addMessage('{0} has selected {1} as their Archon', player.name, link);
            });
            if (player1.owner !== player1.player) {
                this.game.reInitialisePlayers(true);
            }
        }
    }

    firstDeck() {
        if (!this.game.adaptiveFirstDeck) {
            const allPlayersShuffled = _.shuffle(this.game.getPlayers());
            this.game.adaptiveFirstDeck = allPlayersShuffled.shift().deckData;
        }
    }
}

module.exports = AdaptiveDeckSelectionPrompt;
