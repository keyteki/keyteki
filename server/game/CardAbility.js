const ThenAbility = require('./ThenAbility');

class CardAbility extends ThenAbility {
    constructor(game, card, properties) {
        super(game, card, properties);

        this.location = properties.location || 'play area';
        this.printedAbility = properties.printedAbility === false ? false : true;

        // When effectStyle is 'all', use sequential execution to interleave messages with events
        if (properties.effectStyle === 'all' && !properties.handler) {
            this.handler = this.executeActionsSequentially;
        }
    }

    // Execute each action sequentially, printing its effectMsg before resolving its events
    executeActionsSequentially(context) {
        const actions = this.getGameActions(context);
        for (const action of actions) {
            action.preEventHandler(context);
        }

        // Track all events across sequential execution for 'then' condition checking
        const allEvents = [];
        this.game.queueSimpleStep(() => this.executeNextAction(actions, context, 0, allEvents));
    }

    executeNextAction(actions, context, index, allEvents) {
        if (index >= actions.length) {
            // All actions processed, handle 'then' abilities
            this.handleThenAbilities(context, actions, allEvents);
            return;
        }

        const action = actions[index];
        const events = action.getEventArray(context);

        // Track events for 'then' condition checking
        allEvents.push(...events);

        // Print effectMsg for this action if it has legal targets.
        // Skip when the action defers messaging (it prints its own chat
        // message during execution) so we don't double-print.
        if (action.hasLegalTarget(context) && action.effectMsg && !action.defersMessage) {
            this.addMessage(
                this.getMessageArgs(context, action.effectMsg, [action.target], action.effectArgs)
            );
        }

        // Open event window for this action's events
        if (events.length > 0) {
            this.game.openEventWindow(events);
        }

        // Queue the next action
        this.game.queueSimpleStep(() =>
            this.executeNextAction(actions, context, index + 1, allEvents)
        );
    }

    handleThenAbilities(context, actions, allEvents) {
        this.resolveThenIfNeeded(context, allEvents);
        this.runPostHandlers(actions, context);
        this.game.queueSimpleStep(() => this.game.checkGameState());
    }

    isInValidLocation(context) {
        return this.card.type === 'event'
            ? context.player.isCardInPlayableLocation(context.source, 'play')
            : this.location.includes(this.card.location);
    }

    meetsRequirements(context, ignoredRequirements) {
        if (!this.card.checkRestrictions('triggerAbilities', context)) {
            return 'cannotTrigger';
        }

        return super.meetsRequirements(context, ignoredRequirements);
    }

    addMessage(messageArgs) {
        let message = '';
        for (let i = 0; i < messageArgs.length; ++i) {
            message += `{${i}}`;
        }

        if (this.grantedBy) {
            message += ` (gained from {${messageArgs.length}})`;
            messageArgs = [...messageArgs, this.grantedBy];
        }

        if (this.properties.effectAlert) {
            this.game.addAlert('bell', message, ...messageArgs);
        } else {
            this.game.addMessage(message, ...messageArgs);
        }
    }

    getMessageArgs(
        context,
        effectMessage = null,
        effectArgs = [],
        extraArgs = null,
        previousMessageArgs = null,
        last = false
    ) {
        const messageArgs = previousMessageArgs || [
            context.player,
            context.source.type === 'event' ? ' plays ' : ' uses ',
            context.source
        ];

        // effectMessage: Player1 plays Assassination
        if (effectMessage) {
            if (extraArgs) {
                if (typeof extraArgs === 'function') {
                    extraArgs = extraArgs(context);
                }

                effectArgs = effectArgs.concat(extraArgs);
            }

            // to
            if (messageArgs.indexOf(' to ') === -1) {
                messageArgs.push(' to ');
            } else {
                // appending a message
                messageArgs.push(last ? '; and ' : '; ');
            }

            // discard Stoic Gunso
            messageArgs.push({
                message: this.game.gameChat.getFormattedMessage(effectMessage, ...effectArgs)
            });
        }

        return messageArgs;
    }

    displayMessage(context) {
        if (this.properties.preferActionPromptMessage) {
            return;
        }

        if (this.properties.message) {
            this.displayCustomMessage(context);
            return;
        }

        if (this.properties.effect) {
            this.displayEffectMessage(context);
            return;
        }

        // effectStyle: 'all' prints messages during sequential execution, not here
        if (this.properties.effectStyle === 'all') {
            return;
        }

        this.displayGameActionMessage(context);
    }

    displayCustomMessage(context) {
        let messageArgs = this.properties.messageArgs;
        if (typeof messageArgs === 'function') {
            messageArgs = messageArgs(context);
        }

        if (!Array.isArray(messageArgs)) {
            messageArgs = [messageArgs];
        }

        if (this.properties.effectAlert) {
            this.game.addAlert('bell', this.properties.message, ...messageArgs);
        } else {
            this.game.addMessage(this.properties.message, ...messageArgs);
        }
    }

    displayEffectMessage(context) {
        this.addMessage(
            this.getMessageArgs(
                context,
                this.properties.effect,
                [context.target || context.source],
                this.properties.effectArgs
            )
        );
    }

    displayGameActionMessage(context) {
        const gameActions = this.getGameActions(context).filter((gameAction) =>
            gameAction.hasLegalTarget(context)
        );

        if (!gameActions || gameActions.length === 0) {
            // If a `then:` block will provide its own messaging, skip the
            // bare "uses {source}" default; the `then:` ability will speak
            // for itself.
            if (this.properties.then) {
                return;
            }
            this.addMessage(this.getMessageArgs(context));
            return;
        }

        // Skip actions that handle their own messaging during execution
        // (they set `defersMessage = true` and emit their own chat output).
        // Cards that want even the inline chat suppressed pass
        // `chatMessage: false` to the action.
        const messagingActions = gameActions.filter((ga) => !ga.defersMessage);
        if (messagingActions.length === 0) {
            return;
        }

        let messageArgs = this.getMessageArgs(
            context,
            messagingActions[0].effectMsg,
            [messagingActions[0].target],
            messagingActions[0].effectArgs
        );

        if (this.properties.effectStyle === 'append') {
            for (let i = 1; i < messagingActions.length; ++i) {
                const gameAction = messagingActions[i];
                messageArgs = this.getMessageArgs(
                    context,
                    gameAction.effectMsg,
                    [gameAction.target],
                    gameAction.effectArgs,
                    messageArgs,
                    i === messagingActions.length - 1
                );
            }
        }

        this.addMessage(messageArgs);
    }

    isPlay() {
        return false;
    }

    isReap() {
        return false;
    }

    isFight() {
        return false;
    }

    isTriggeredAbility() {
        return true;
    }
}

module.exports = CardAbility;
