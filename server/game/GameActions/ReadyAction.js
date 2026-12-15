const { EVENTS } = require('../Events/types');
const CardGameAction = require('./CardGameAction');

class ReadyAction extends CardGameAction {
    setup() {
        this.name = 'ready';
        this.targetType = ['creature', 'artifact'];
        this.effectMsg = 'ready {0}';
    }

    canAffect(card, context) {
        return (
            card.location === 'play area' &&
            card.checkRestrictions('ready', context) &&
            super.canAffect(card, context)
        );
    }

    // Already-ready cards stay targetable so prompts like "Ready a creature"
    // can pick them, but only exhausted cards raise onCardReadied.
    willActuallyReady(card, context) {
        return card.exhausted && this.canAffect(card, context);
    }

    getEvent(card, context) {
        return super.createEvent(EVENTS.onCardReadied, { card, context }, () => card.ready());
    }

    getBatchedEvent(card, context) {
        const event = this.getEvent(card, context);
        event.batched = true;
        return event;
    }

    checkEventCondition(event) {
        if (event.name === EVENTS.onCardsReadied) {
            return true;
        }

        return event.card.exhausted && super.checkEventCondition(event);
    }

    getEventArray(context) {
        const cards = this.target.filter((card) => this.willActuallyReady(card, context));
        if (cards.length === 1) {
            return [this.getEvent(cards[0], context)];
        }

        // An event is still needed when nothing readies so that `then`
        // continuations run (e.g. Smite readies a possibly-ready creature).
        return [
            super.createEvent(EVENTS.onCardsReadied, { cards, context }, (event) =>
                this.readyOneAtATime(event.cards, context)
            )
        ];
    }

    readyOneAtATime(cards, context) {
        const game = context.game;
        const handled = new Set();

        const readyNext = () => {
            const remaining = cards.filter(
                (card) => !handled.has(card) && this.willActuallyReady(card, context)
            );
            if (remaining.length === 0) {
                return;
            }

            if (remaining.length === 1 || !this.orderMatters(remaining, context)) {
                handled.add(remaining[0]);
                this.readyCard(remaining[0], context, readyNext);
                return;
            }

            game.promptForSelect(game.activePlayer, {
                activePromptTitle: 'Choose a card to ready',
                context: context,
                source: context.source.type ? context.source : 'Ready cards',
                cardType: ['creature', 'artifact'],
                controller: 'any',
                cardCondition: (card) => remaining.includes(card),
                onSelect: (_player, card) => {
                    handled.add(card);
                    this.readyCard(card, context, readyNext);
                    return true;
                }
            });
        };

        readyNext();
    }

    readyCard(card, context, readyNext) {
        const game = context.game;
        game.queueSimpleStep(() => {
            game.openEventWindow([this.getBatchedEvent(card, context)]);
        });
        game.queueSimpleStep(readyNext);
    }

    orderMatters(cards, context) {
        const game = context.game;
        if (!game.activePlayer.optionSettings.orderForcedAbilities) {
            return false;
        }

        const abilities = game
            .getPlayers()
            .flatMap((player) => player.cardsInPlay)
            .flatMap((card) => [card, ...card.upgrades])
            .flatMap((card) => card.reactions)
            .filter((ability) => ability.events && ability.when[EVENTS.onCardReadied]);

        return cards.some((card) => {
            const event = this.getBatchedEvent(card, context);
            return abilities.some((ability) =>
                ability.isTriggeredByEvent(event, ability.createContext(undefined, event))
            );
        });
    }
}

module.exports = ReadyAction;
