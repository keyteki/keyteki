const BaseStepWithPipeline = require('../gamesteps/basestepwithpipeline.js');
const ForcedTriggeredAbilityWindow = require('../gamesteps/forcedtriggeredabilitywindow.js');
const DestroyedAbilityWindow = require('../gamesteps/DestroyedAbilityWindow.js');
const SimpleStep = require('../gamesteps/simplestep.js');
const { EVENTS } = require('./types.js');

class EventWindow extends BaseStepWithPipeline {
    constructor(game, event) {
        super(game);
        this.event = event;
        this.initialise();
    }

    initialise() {
        this.pipeline.initialise([
            new SimpleStep(this.game, () => this.checkEventCondition()),
            new SimpleStep(this.game, () => this.openAbilityWindow('interrupt')),
            new SimpleStep(this.game, () => this.preResolutionEffects()),
            new SimpleStep(this.game, () => this.executeHandler()),
            new SimpleStep(this.game, () => this.checkForSubEvent()),
            new SimpleStep(this.game, () => this.game.discardOrder.endBatch(this.discardBatch)),
            new SimpleStep(this.game, () => this.checkGameState()),
            new SimpleStep(this.game, () => this.openAbilityWindow('reaction'))
        ]);
    }

    checkEventCondition() {
        this.discardBatch = this.game.discardOrder.startBatch();
        this.event.checkCondition();
    }

    openAbilityWindow(abilityType) {
        let events = this.event.getSimultaneousEvents();
        if (events.length === 0 || (abilityType === 'reaction' && !this.event.openReactionWindow)) {
            return;
        }

        if (
            abilityType === 'interrupt' &&
            events.some((event) => event.name === EVENTS.onCardLeavesPlay)
        ) {
            // If this destruction was triggered by another card's Destroyed:
            // ability, batch its triggers into the outer destruction window
            // instead of opening a nested one. The outer window picks up the
            // new triggers via emitEvents on its next iteration and the batched
            // leavesPlay event is appended to the outer window's anchor event
            // by DestroyedAbilityWindow.
            if (this.game.currentDestructionWindow) {
                // Cards already tagged for destruction (batched cascades, or a
                // Destroyed: ability moving its own card) are handled by the
                // outer window. Any other card leaving play (e.g. Sleight
                // shuffling creatures into decks) still needs an interrupt
                // window so replacement effects like ward can apply. Use a
                // plain window so the outer destruction window stays current.
                const eventsToExclude = events.filter(
                    (event) =>
                        event.name === EVENTS.onCardLeavesPlay &&
                        (event.deferReactions || event.card.moribund)
                );
                if (
                    events.every(
                        (event) =>
                            event.name !== EVENTS.onCardLeavesPlay ||
                            eventsToExclude.includes(event)
                    )
                ) {
                    return;
                }
                this.queueStep(
                    new ForcedTriggeredAbilityWindow(this.game, abilityType, this, eventsToExclude)
                );
                return;
            }
            this.queueStep(new DestroyedAbilityWindow(this.game, abilityType, this));
        } else {
            let eventsToExclude = [];
            if (abilityType === 'reaction') {
                // Batched destructions react later, from the outer destruction window
                eventsToExclude = events.filter((event) => event.deferReactions);
                events = events.filter((event) => !event.deferReactions);
                if (events.length === 0) {
                    return;
                }

                this.game.checkDelayedEffects(events);
            }

            this.queueStep(
                new ForcedTriggeredAbilityWindow(this.game, abilityType, this, eventsToExclude)
            );
        }
    }

    preResolutionEffects() {
        for (const event of this.event.getSimultaneousEvents()) {
            this.game.emit(event.name + ':preResolution', event);
        }
    }

    executeHandler() {
        const events = this.event.getSimultaneousEvents();
        for (const event of events) {
            // need to checkCondition here to ensure the event won't fizzle due to another event's resolution (e.g. double honoring an ordinary character with YR etc.)
            event.checkCondition();
            if (!event.cancelled) {
                event.executeHandler();
            }

            this.game.emit(event.name, event);
        }
    }

    checkGameState() {
        if (this.forceGameStateCheck) {
            this.forceGameStateCheck = false;
            this.game.checkGameState(true);
            return;
        }

        const events = this.event.getSimultaneousEvents();
        if (!events.every((event) => event.noGameStateCheck)) {
            this.game.checkGameState(events.some((event) => event.handler));
        }
    }

    checkForSubEvent() {
        if (this.event.subEvent) {
            const currentSubEvent = this.event.subEvent;
            this.event.subEvent = null;
            this.queueStep(new EventWindow(this.game, currentSubEvent));
            if (!currentSubEvent.openReactionWindow) {
                this.queueStep(
                    new SimpleStep(this.game, () => {
                        this.event.addChildEvent(currentSubEvent);
                        currentSubEvent.openReactionWindow = true;
                    })
                );
            }

            // After the sub-event resolves, propagate its leavesPlayEvent
            // and clone up so parent events reflect the card's final state
            // before leaving play.
            this.queueStep(
                new SimpleStep(this.game, () => {
                    const lpe =
                        this.event.leavesPlayEvent === currentSubEvent
                            ? currentSubEvent
                            : currentSubEvent.leavesPlayEvent;
                    if (lpe && !lpe.cancelled) {
                        this.event.leavesPlayEvent = lpe;
                        if (this.event.card === lpe.card) {
                            this.event.clone = lpe.clone;
                        }
                    }
                })
            );

            this.queueStep(new SimpleStep(this.game, () => this.checkForSubEvent()));
        }
    }
}

module.exports = EventWindow;
