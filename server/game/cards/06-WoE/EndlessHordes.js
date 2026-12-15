const Card = require('../../Card.js');

class EndlessHordes extends Card {
    // Play: For each enemy creature, make a token creature, ready it,
    // and have it fight that enemy creature, ignoring taunt. Resolve
    // these fights one at a time.
    setupCardAbilities(ability) {
        const makeToken = ability.actions.makeTokenCreature();
        const newToken = () => makeToken.target.filter((card) => card.location === 'play area');
        let unfought = [];

        this.play({
            condition: (context) => !!context.player.opponent,
            effect: 'make a token creature for each enemy creature, and ready and fight with each one',
            gameAction: ability.actions.sequentialForEach((context) => {
                unfought = context.player.opponent.creaturesInPlay.slice();
                return {
                    num: unfought.length,
                    action: ability.actions.sequential([
                        makeToken,
                        ability.actions.ready(() => ({ target: newToken() })),
                        ability.actions.fight(() => ({
                            target: newToken(),
                            ignoreTaunt: true,
                            fightCardCondition: (card) => unfought.includes(card),
                            resolveFightPostHandler: (_, action) => {
                                unfought = unfought.filter((card) => !action.target.includes(card));
                            }
                        }))
                    ])
                };
            })
        });
    }
}

EndlessHordes.id = 'endless-hordes';

module.exports = EndlessHordes;
