const Card = require('../../Card.js');
const { EVENTS } = require('../../Events/types.js');

class TheChosenOne extends Card {
    // Instead of readying creatures they control during their “ready cards” step, your opponent deals 1D to The Chosen One for each exhausted creature they control.
    setupCardAbilities(ability) {
        this.interrupt({
            when: {
                onCardsReadied: (event, context) =>
                    this.isOpponentReadyPhase(context) &&
                    event.cards.some((card) => this.isOpponentCreature(card, context)),
                onCardReadied: (event, context) =>
                    !event.batched &&
                    this.isOpponentReadyPhase(context) &&
                    this.isOpponentCreature(event.card, context)
            },
            gameAction: [
                ability.actions.changeEvent((context) =>
                    context.event.name === EVENTS.onCardsReadied
                        ? {
                              event: context.event,
                              cards: context.event.cards.filter(
                                  (card) => !this.isOpponentCreature(card, context)
                              )
                          }
                        : { event: context.event, cancel: true }
                ),
                ability.actions.dealDamage((context) => ({
                    amount: context.player.opponent.creaturesInPlay.filter((card) => card.exhausted)
                        .length
                }))
            ],
            effect: 'prevent {1} from readying their creatures and deal {2} damage to {0}',
            effectArgs: (context) => [
                context.player.opponent,
                context.player.opponent.creaturesInPlay.filter((card) => card.exhausted).length
            ]
        });
    }

    isOpponentReadyPhase(context) {
        return (
            context.game.currentPhase === 'ready' &&
            context.game.activePlayer === context.player.opponent
        );
    }

    isOpponentCreature(card, context) {
        return card.type === 'creature' && card.controller === context.player.opponent;
    }
}

TheChosenOne.id = 'the-chosen-one';

module.exports = TheChosenOne;
