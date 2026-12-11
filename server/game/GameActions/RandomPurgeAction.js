const _ = require('underscore');
const { EVENTS } = require('../Events/types');
const PlayerAction = require('./PlayerAction');

class RandomPurgeAction extends PlayerAction {
    setDefaultProperties() {
        this.amount = 1;
        // hand, archives or discard
        this.location = 'hand';
    }

    setup() {
        super.setup();
        this.name = 'purge';
        this.effectMsg =
            'purge ' +
            (this.amount === 1 ? 'a card' : `${this.amount} cards`) +
            ` at random from {0}'s ${this.location === 'discard' ? 'discard pile' : this.location}`;
    }

    canAffect(player, context) {
        return this.amount === 0 ? false : super.canAffect(player, context);
    }

    getEvent(player, context) {
        return super.createEvent(EVENTS.unnamedEvent, { player, context }, () => {
            const cards = _.sample(player.getSourceList(this.location), this.amount);

            if (cards.length > 0) {
                context.game.addMessage('{0} purges {1} at random', player, cards);
                context.game.actions.purge().resolve(cards, context);
            } else {
                context.game.addMessage('{0} purges no cards', player);
            }
        });
    }
}

module.exports = RandomPurgeAction;
