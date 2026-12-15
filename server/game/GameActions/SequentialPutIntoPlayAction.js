const { EVENTS } = require('../Events/types');
const CardListSelector = require('./CardListSelector');
const GameAction = require('./GameAction');

class SequentialPutIntoPlayAction extends GameAction {
    setDefaultProperties() {
        this.revealList = [];
        this.ready = false;
        this.forEach = [];
        this.controller = null;
        this.numPlayAllowances = 1;
        this.onePlayerAtATime = false;
    }

    setup() {
        super.setup();
        if (!Array.isArray(this.forEach)) {
            this.forEach = [this.forEach];
        }

        this.effectMsg = 'do several things';
    }

    hasLegalTarget(context) {
        this.update(context);
        return this.forEach.length > 0;
    }

    canAffect() {
        return true;
    }

    queueActionSteps(context, element) {
        const action = context.game.actions.putIntoPlay({
            controller: this.controller,
            ready: this.ready,
            numPlayAllowances: this.numPlayAllowances
        });

        context.game.queueSimpleStep(() => {
            action.setDefaultTarget(() => element);
            action.preEventHandler(context);
        });

        context.game.queueSimpleStep(() =>
            context.game.openEventWindow(action.getEventArray(context))
        );
    }

    filterAndApplyAction(context, forEach, currentPlayer = null) {
        let filteredForEach = forEach.filter(
            (card) => !card.gigantic || forEach.some((part) => part.id === card.compositeId)
        );
        if (
            this.onePlayerAtATime &&
            filteredForEach.some((card) => card.controller === currentPlayer)
        ) {
            filteredForEach = filteredForEach.filter((card) => card.controller === currentPlayer);
        }
        const remaining = (card) => forEach.filter((c) => c !== card && c !== card.composedPart);

        if (filteredForEach.length > 1) {
            context.game.promptForSelect(context.game.activePlayer, {
                activePromptTitle: 'Choose a creature to put into play',
                selector: new CardListSelector(filteredForEach, this.revealList),
                source: context.source,
                revealTargets: this.revealList.length > 0,
                onSelect: (player, card) => {
                    this.queueActionSteps(context, card);
                    context.game.queueSimpleStep(() =>
                        this.filterAndApplyAction(context, remaining(card), card.controller)
                    );
                    return true;
                }
            });
        } else if (filteredForEach.length === 1) {
            const card = filteredForEach[0];
            this.queueActionSteps(context, card);
            if (this.onePlayerAtATime) {
                context.game.queueSimpleStep(() =>
                    this.filterAndApplyAction(context, remaining(card), card.controller)
                );
            }
        }
    }

    getEventArray(context) {
        return [
            super.createEvent(EVENTS.unnamedEvent, {}, () => {
                this.filterAndApplyAction(context, this.forEach);
            })
        ];
    }
}

module.exports = SequentialPutIntoPlayAction;
