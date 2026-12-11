const Card = require('../../Card.js');

class TheOldTinker extends Card {
    // Reap: Discard a card from your hand. Draw a card.
    setupCardAbilities(ability) {
        this.reap({
            target: {
                activePromptTitle: 'Choose a card to discard',
                controller: 'self',
                location: 'hand',
                gameAction: ability.actions.discard()
            },
            then: {
                alwaysTriggers: true,
                gameAction: ability.actions.draw()
            }
        });
    }
}

TheOldTinker.id = 'the-old-tinker';

module.exports = TheOldTinker;
