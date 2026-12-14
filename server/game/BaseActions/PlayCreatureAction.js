const BasePlayAction = require('./BasePlayAction');

class PlayCreatureAction extends BasePlayAction {
    constructor(card) {
        super(card);
        this.title = 'Play this creature';
        this.deploy = false;
    }

    // Shown once the play can no longer be cancelled, by addSubEvent
    displayMessage() {}

    addSubEvent(event, context) {
        super.addSubEvent(event, context);
        const action = context.game.actions.putIntoPlay({
            myControl: true,
            deploy: this.deploy,
            beingPlayed: true
        });
        if (!action.canCancelPlay(context.source, context)) {
            super.displayMessage(context);
            action.preEventHandler(context);
        } else {
            action.preEventHandler(context);
            context.game.queueSimpleStep(() => {
                if (!event.cancelled) {
                    super.displayMessage(context);
                }
            });
        }
        event.putIntoPlayEvent = action.getEvent(context.source, context);
        event.addChildEvent(event.putIntoPlayEvent);
    }

    executeHandler(context) {
        if (context.source.giganticBottom && !context.source.composedPart) {
            // A card played from under another card isn't in any of the player's lists
            const list = context.source.controller.getSourceList(context.source.location) || [];
            const parts = list.filter((part) => context.source.compositeId === part.id);

            if (parts.length > 1) {
                // if there are two gigantic top parts, it could be relevant to choose among them
                // if they have different enhancements
                context.game.promptForSelect(context.game.activePlayer, {
                    source: context.source,
                    activePromptTitle: 'Choose a top part to play',
                    cardType: 'creature',
                    location: 'hand',
                    cardCondition: (card) => parts.includes(card),
                    onSelect: (p, part) => {
                        context.source.composedPart = part;
                        super.executeHandler(context);
                        return true;
                    }
                });
            } else {
                super.executeHandler(context);
            }
        } else {
            super.executeHandler(context);
        }
    }
}

module.exports = PlayCreatureAction;
