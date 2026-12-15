const { EVENTS } = require('../Events/types');
const CardGameAction = require('./CardGameAction');

class ReadyAction extends CardGameAction {
    setDefaultProperties() {
        this.message = null;
        this.messageArgs = [];
        this.readyCondition = null;
    }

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
        return (
            card.exhausted &&
            this.canAffect(card, context) &&
            (!this.readyCondition || this.readyCondition(card, context))
        );
    }

    getEvent(card, context, announce = () => {}) {
        return super.createEvent(EVENTS.onCardReadied, { card, context }, () => {
            announce();
            card.ready();
        });
    }

    getBatchedEvent(card, context, announce) {
        const event = this.getEvent(card, context, announce);
        event.batched = true;
        return event;
    }

    checkEventCondition(event) {
        if (event.name === EVENTS.onCardsReadied) {
            return true;
        }

        return (
            this.willActuallyReady(event.card, event.context) && super.checkEventCondition(event)
        );
    }

    getEventArray(context) {
        const cards = this.target.filter((card) => this.willActuallyReady(card, context));

        // The message waits for the first card that readies, so nothing is
        // logged when a replacement effect (The Chosen One) stops every ready.
        let announced = !this.message;
        const announce = () => {
            if (!announced) {
                announced = true;
                context.game.addMessage(this.message, ...this.messageArgs);
            }
        };

        if (cards.length === 1) {
            return [this.getEvent(cards[0], context, announce)];
        }

        // An event is still needed when nothing readies so that `then`
        // continuations run (e.g. Smite readies a possibly-ready creature).
        return [
            super.createEvent(EVENTS.onCardsReadied, { cards, context }, (event) =>
                this.readyOneAtATime(event.cards, context, announce)
            )
        ];
    }

    readyOneAtATime(cards, context, announce) {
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
                this.readyCard(remaining[0], context, announce, readyNext);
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
                    this.readyCard(card, context, announce, readyNext);
                    return true;
                }
            });
        };

        readyNext();
    }

    readyCard(card, context, announce, readyNext) {
        const game = context.game;
        game.queueSimpleStep(() => {
            game.openEventWindow([this.getBatchedEvent(card, context, announce)]);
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
