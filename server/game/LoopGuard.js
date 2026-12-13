const LoopThreshold = 25;
const ExtraResolutionChoices = [0, 1, 5, 10, 50, 100];

/**
 * Infinite loops (rulebook glossary): the active player chooses how many times
 * the loop resolves, then the loop stops and the affected card is removed from
 * play to its owner's discard pile without being destroyed.
 *
 * A loop can't be known in advance, so an ability resolving more than
 * LoopThreshold times for the same card within one action, or one step of the turn, is treated as one.
 */
class LoopGuard {
    constructor(game) {
        this.game = game;
        this.reset();
    }

    reset() {
        this.resolutions = new Map();
        this.loop = null;
    }

    getEntry(context) {
        let byCard = this.resolutions.get(context.ability);
        if (!byCard) {
            byCard = new Map();
            this.resolutions.set(context.ability, byCard);
        }

        const card = context.event?.card ?? context.source;
        let entry = byCard.get(card);
        if (!entry) {
            entry = { count: 0, limit: undefined, source: context.source };
            byCard.set(card, entry);
        }

        return entry;
    }

    checkResolution(context, cancel) {
        if (!context.ability) {
            return;
        }

        const entry = this.getEntry(context);
        entry.count++;

        // Every ability in a loop repeats, but only the first one past the threshold counts the loop
        if (this.loop && this.loop !== entry) {
            return;
        }

        if (!this.loop && entry.count > LoopThreshold) {
            this.loop = entry;
            this.promptForLimit(context, entry, cancel);
        } else if (this.loop && entry.count > entry.limit) {
            this.stopLoop(context, cancel);
        }
    }

    promptForLimit(context, entry, cancel) {
        const resolved = entry.count - 1;
        const player = this.game.activePlayer;
        this.game.addAlert(
            'warning',
            '{0} has resolved {1} times and can repeat forever. {2} chooses how many more times to resolve it',
            context.source,
            resolved,
            player
        );
        this.game.promptWithHandlerMenu(player, {
            activePromptTitle: 'Infinite loop: how many more times should it resolve?',
            source: context.source,
            choices: ExtraResolutionChoices.map((n) => (n === 0 ? 'Stop now' : `${n} more`)),
            handlers: ExtraResolutionChoices.map((n) => () => {
                entry.limit = resolved + n;
                if (n > 0) {
                    this.game.addMessage(
                        '{0} chooses to resolve the loop {1} more times',
                        player,
                        n
                    );
                }
            })
        });
        this.game.queueSimpleStep(() => {
            if (entry.limit === undefined) {
                // Prompt cancelled in manual mode: ask again next time round
                this.loop = null;
            } else if (entry.count > entry.limit) {
                this.stopLoop(context, cancel);
            }
        });
    }

    getLoopCards() {
        const cards = new Set();
        for (const byCard of this.resolutions.values()) {
            for (const entry of byCard.values()) {
                if (entry.count >= LoopThreshold && entry.source.location === 'play area') {
                    cards.add(entry.source);
                }
            }
        }

        return [...cards];
    }

    stopLoop(context, cancel) {
        cancel();
        const loopCards = this.getLoopCards();
        this.reset();

        const player = this.game.activePlayer;
        if (loopCards.length === 0) {
            this.game.addMessage('{0} stops resolving the loop', player);
        } else if (loopCards.length === 1) {
            this.removeFromPlay(loopCards[0], context);
        } else {
            this.game.promptForSelect(player, {
                activePromptTitle: 'Choose a card to remove from play',
                cardType: ['creature', 'artifact', 'upgrade'],
                controller: 'any',
                location: 'play area',
                cardCondition: (card) => loopCards.includes(card),
                onSelect: (player, card) => {
                    this.removeFromPlay(card, context);
                    return true;
                }
            });
        }
    }

    removeFromPlay(card, context) {
        if (context.event?.card === card) {
            context.event.cancel();
            context.event.triggeringEvent?.cancel();
        }

        card.moribund = false;
        this.game.addMessage(
            "{0} stops resolving the loop and places {1} in its owner's discard pile",
            this.game.activePlayer,
            card
        );
        card.owner.moveCard(card, 'discard');
    }
}

module.exports = LoopGuard;
