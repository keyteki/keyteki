const { EVENTS } = require('../Events/types.js');
const Phase = require('./phase.js');
const SimpleStep = require('./simplestep.js');

class ReadyPhase extends Phase {
    /**
     * @param {import('../game')} game
     */
    constructor(game) {
        super(game, 'ready');
        this.entrenchedToKeepExhausted = new Set();
        this.initialise([
            new SimpleStep(game, () => this.promptForEntrenched()),
            new SimpleStep(game, () => this.readyCards())
        ]);
    }

    promptForEntrenched() {
        this.entrenchedToKeepExhausted = new Set();
        const player = this.game.activePlayer;
        const context = this.game.getFrameworkContext(player);
        if (!player.checkRestrictions('ready', context)) {
            return;
        }
        const entrenchedCreatures = player.creaturesInPlay.filter(
            (card) =>
                card.exhausted &&
                card.hasKeyword('entrench') &&
                card.checkRestrictions('ready', context)
        );

        if (entrenchedCreatures.length === 0) {
            return;
        }

        this.game.promptForSelect(player, {
            activePromptTitle: 'Select entrenched creatures to keep exhausted',
            source: 'Entrench',
            controls: [],
            mode: 'unlimited',
            cardType: 'creature',
            controller: 'self',
            cardCondition: (card) => entrenchedCreatures.includes(card),
            buttons: [{ text: 'Done', arg: 'done' }],
            onSelect: (_player, cards) => {
                for (const card of cards) {
                    this.entrenchedToKeepExhausted.add(card);
                }
                return true;
            },
            onMenuCommand: () => true
        });
    }

    wouldReadyThisPhase(card, context) {
        return (
            card.exhausted &&
            (!card.hasKeyword('entrench') || !this.entrenchedToKeepExhausted.has(card)) &&
            card.readiesDuringReadyPhase() &&
            card.checkRestrictions('ready', context)
        );
    }

    readyCards() {
        const player = this.game.activePlayer;
        const context = this.game.getFrameworkContext(player);
        if (!player.checkRestrictions('ready', context)) {
            return;
        }

        const cards = player.cardsInPlay.filter((card) => this.wouldReadyThisPhase(card, context));
        if (cards.length === 0) {
            return;
        }

        this.game.raiseEvent(EVENTS.onReadyCardsStep, { player, cards, context }, (event) => {
            if (event.cards.length === 0) {
                return;
            }

            this.game.addMessage('{0} readies their cards', player);
            this.game.actions.ready().resolve(event.cards, context);
        });
    }
}

module.exports = ReadyPhase;
