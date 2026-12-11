const Card = require('../../Card.js');
const playedAdjacentHouses = require('../../playedAdjacentHouses.js');

class HeadsIWin extends Card {
    // At the end of your turn, you may flip Heads, I Win.
    // During your opponent's turn, after your opponent plays a creature adjacent to a creature of the same house, fulfill Heads, I Win.
    setupCardAbilities(ability) {
        this.interrupt({
            when: {
                onTurnEnd: (_, context) =>
                    context.player === this.game.activePlayer && context.source.activeProphecy
            },
            location: 'any',
            optional: true,
            gameAction: ability.actions.flipProphecy((context) => ({
                prophecyCard: context.source
            }))
        });

        this.prophecyReaction({
            when: {
                onCardPlayed: (event, context) =>
                    context.game.activePlayer === context.source.controller.opponent &&
                    event.card.type === 'creature' &&
                    playedAdjacentHouses(event).some(({ played, neighbor }) =>
                        played.some((house) => neighbor.includes(house))
                    )
            },
            gameAction: ability.actions.fulfillProphecy((context) => ({
                card: context.source
            }))
        });
    }
}

HeadsIWin.id = 'heads-i-win';

module.exports = HeadsIWin;
