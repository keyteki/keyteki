const { EVENTS } = require('../Events/types');
const CardGameAction = require('./CardGameAction');

class PlaceUnderAction extends CardGameAction {
    constructor(propertyFactory, isGraft = false) {
        super(propertyFactory);
        this.isGraft = isGraft;
    }

    setDefaultProperties() {
        this.facedown = false;
        this.parent = null;
    }

    setup() {
        super.setup();
        this.name = this.isGraft ? 'graft' : 'placeUnder';
        this.effectArgs = this.parent;
        if (this.isGraft) {
            this.effectMsg = 'graft {0} onto {1}';
        } else if (this.facedown) {
            this.effectMsg = 'place a card facedown under {1}';
        } else {
            this.effectMsg = 'place {0} faceup under {1}';
        }
    }

    canAffect(card, context) {
        return this.parent && super.canAffect(card, context);
    }

    placeUnder(card) {
        const controller = card.controller;
        const oldTopOfDeck = controller.deck[0];
        card.controller.removeCardFromPile(card);
        if (card.location === 'play area') {
            card.clearDependentCards();
            card.onLeavesPlay();
        }

        // Split the composed halves of a gigantic creature
        if (card.gigantic && card.composedPart) {
            this.placeUnder(card.composedPart);
            card.composedPart = null;
            card.image = card.id;
        }

        card.controller = this.parent.controller;
        card.parent = this.parent;
        card.moveTo(this.isGraft ? 'grafted' : 'under');
        card.facedown = this.facedown;
        this.parent.childCards.push(card);
        controller.checkDeckAfterCardMove(oldTopOfDeck);
    }

    getEvent(card, context) {
        return super.createEvent(
            this.isGraft ? EVENTS.onCardGrafted : EVENTS.onPlaceUnder,
            { card, context },
            (event) => {
                if (card.location === 'play area') {
                    event.leavesPlayEvent = context.game.getEvent(
                        EVENTS.onCardLeavesPlay,
                        { card, context },
                        () => this.placeUnder(card)
                    );
                    event.addSubEvent(event.leavesPlayEvent);
                } else {
                    this.placeUnder(card);
                }
            }
        );
    }
}

module.exports = PlaceUnderAction;
