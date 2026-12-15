const Card = require('../../Card.js');

class GreedyReprisal extends Card {
    // Play: For each A in your opponent's pool, destroy a creature.
    // Fate: Deal 2 to a friendly creature for each point of armor on enemy creatures.
    setupCardAbilities(ability) {
        this.play({
            condition: (context) => context.player.opponent && context.player.opponent.amber > 0,
            effect: "destroy a creature for each amber in {1}'s pool",
            effectArgs: (context) => [context.player.opponent],
            gameAction: ability.actions.sequentialForEach((context) => ({
                num: context.player.opponent.amber,
                action: ability.actions.destroy({
                    promptForSelect: {
                        activePromptTitle: 'Choose a creature to destroy',
                        cardCondition: (card) => !card.moribund,
                        cardType: 'creature',
                        message: '{0} uses {1} to destroy {2}',
                        messageArgs: (cards) => [context.player, context.source, cards]
                    }
                })
            }))
        });

        this.fate({
            effect: 'deal 2 damage to a friendly creature for each point of armor on enemy creatures',
            gameAction: ability.actions.allocateDamage((context) => ({
                damageStep: 2,
                numSteps: context.game.activePlayer.opponent.creaturesInPlay.reduce(
                    (sum, card) => sum + card.armor,
                    0
                ),
                controller: 'opponent'
            }))
        });
    }
}

GreedyReprisal.id = 'greedy-reprisal';

module.exports = GreedyReprisal;
