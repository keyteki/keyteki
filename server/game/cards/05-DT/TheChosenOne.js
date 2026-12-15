const Card = require('../../Card.js');
const { EVENTS } = require('../../Events/types.js');

class TheChosenOne extends Card {
    // Instead of readying creatures they control during their “ready cards” step, your opponent deals 1D to The Chosen One for each exhausted creature they control.
    setupCardAbilities(ability) {
        this.interrupt({
            when: {
                onReadyCardsStep: (event, context) =>
                    event.player === context.player.opponent &&
                    event.cards.some((card) => card.type === 'creature'),
                onCardReadied: (event, context) =>
                    context.game.currentPhase === 'ready' &&
                    context.game.activePlayer === context.player.opponent &&
                    event.card.type === 'creature' &&
                    event.card.controller === context.player.opponent
            },
            gameAction: [
                ability.actions.changeEvent((context) =>
                    context.event.name === EVENTS.onReadyCardsStep
                        ? {
                              event: context.event,
                              cards: context.event.cards.filter((card) => card.type !== 'creature')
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
}

TheChosenOne.id = 'the-chosen-one';

module.exports = TheChosenOne;
