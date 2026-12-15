const UiPrompt = require('../uiprompt.js');
const DiscardAction = require('../../BaseActions/DiscardAction');
const RaiseTideAction = require('../../GameActions/RaiseTideAction');
const UseAction = require('../../GameActions/UseAction');
const ActivateProphecyAction = require('../../GameActions/ActivateProphecyAction');

class ActionWindow extends UiPrompt {
    static handPlayActions(player, card) {
        return card.getLegalActions(player).filter((action) => action.title.includes('Play'));
    }

    static handDiscardContext(player, card) {
        const discardAction = new DiscardAction(card);
        const context = discardAction.createContext(player);
        return discardAction.meetsRequirements(context, []) ? null : context;
    }

    static handDropActs(player, card, to) {
        if (to === 'play area') {
            return ActionWindow.handPlayActions(player, card).length > 0;
        }

        return to === 'discard' && !!ActionWindow.handDiscardContext(player, card);
    }

    onCardClicked(player, card) {
        if (player === this.game.activePlayer && card.controller === player) {
            if (card.location === 'play area') {
                const useAction = new UseAction({ ignoreHouse: false });
                const context = this.game.getFrameworkContext(player);
                if (useAction.canAffect(card, context)) {
                    useAction.resolve(card, context);
                    this.game.queueSimpleStep(() => this.checkForPhaseEnding());
                    return true;
                }
            } else if (card.use(player)) {
                this.game.queueSimpleStep(() => this.checkForPhaseEnding());
                return true;
            }
        }

        return false;
    }

    onCardDragged(player, card, from, to, flank) {
        if (
            player === this.game.activePlayer &&
            card.controller === player &&
            from === 'play area' &&
            card.type === 'creature' &&
            ['reap', 'fight', 'action'].includes(to)
        ) {
            this.useDraggedCreature(player, card, to, flank);
            this.game.queueSimpleStep(() => this.checkForPhaseEnding());
            return true;
        }

        if (player === this.game.activePlayer && card.controller === player && from === 'hand') {
            if (to === 'play area') {
                const playActions = ActionWindow.handPlayActions(player, card);
                const playContext = (action) =>
                    Object.assign(action.createContext(player), { droppedOnFlank: flank });
                // A creature that can be an upgrade is dropped on a flank or deploy zone, or on the upgrade zone
                const zoneTitle =
                    flank && (flank === 'upgrade' ? 'Play this upgrade' : 'Play this creature');
                const zoneAction = playActions.find((action) => action.title === zoneTitle);
                if (zoneAction) {
                    this.game.resolveAbility(playContext(zoneAction));
                } else if (playActions.length === 1) {
                    this.game.resolveAbility(playContext(playActions[0]));
                } else if (playActions.length > 1) {
                    this.game.promptWithHandlerMenu(player, {
                        activePromptTitle: 'How would you like to play this card?',
                        source: card,
                        choices: playActions.map((action) => action.title).concat('Cancel'),
                        handlers: playActions
                            .map((action) => () => {
                                this.game.resolveAbility(playContext(action));
                            })
                            .concat(() => true)
                    });
                }
            } else if (to === 'discard') {
                const context = ActionWindow.handDiscardContext(player, card);
                if (context) {
                    this.game.resolveAbility(context);
                }
            } else {
                return false;
            }

            this.game.queueSimpleStep(() => this.checkForPhaseEnding());
            return true;
        }

        return false;
    }

    useDraggedCreature(player, card, use, target) {
        const legalActions = card.getLegalActions(player);
        const resolve = (action) => this.game.resolveAbility(action.createContext(player));

        if (use === 'reap') {
            const action =
                legalActions.find((action) => action.reap) ||
                legalActions.find((action) => action.unstun);
            if (action) {
                resolve(action);
            }
        } else if (use === 'fight') {
            if (!target || !legalActions.some((action) => action.fight)) {
                return;
            }

            const fight = card.getFightAction((creature) => creature === target);
            const context = fight.createContext(player);
            if (!fight.meetsRequirements(context, [])) {
                context.targetChosen = true;
                this.game.resolveAbility(context);
            }
        } else {
            const abilities = legalActions.filter(
                (action) => !action.reap && !action.fight && !action.unstun
            );
            if (abilities.length === 1) {
                resolve(abilities[0]);
            } else if (abilities.length > 1) {
                this.game.promptWithHandlerMenu(player, {
                    activePromptTitle: 'Choose an ability:',
                    source: card,
                    choices: abilities.map((action) => action.title).concat('Cancel'),
                    handlers: abilities.map((action) => () => resolve(action)).concat(() => true)
                });
            }
        }
    }

    onTideClicked(player) {
        const raiseTideAction = new RaiseTideAction({
            showMessage: true,
            chainCost: 3 + player.sumEffects('modifyTideCost')
        });
        const context = this.game.getFrameworkContext(player);
        if (raiseTideAction.canAffect(player, context)) {
            this.game.promptWithHandlerMenu(player, {
                activePromptTitle: 'Raise the Tide?',
                choices: ['Yes', 'No'],
                handlers: [
                    () => {
                        raiseTideAction.resolve(player, context);
                        return true;
                    },
                    () => true
                ]
            });
        }

        return true;
    }

    onProphecyClicked(player, prophecyCard) {
        const activateProphecyAction = new ActivateProphecyAction({ prophecyCard: prophecyCard });
        const context = this.game.getFrameworkContext(player);
        context.source = prophecyCard;
        if (activateProphecyAction.canAffect(player, context)) {
            this.game.promptWithHandlerMenu(player, {
                activePromptTitle: 'Activate prophecy?',
                source: prophecyCard,
                choices: ['Yes', 'No'],
                handlers: [
                    () => {
                        activateProphecyAction.resolve(player, context);
                        return true;
                    },
                    () => true
                ]
            });
        }

        return true;
    }

    checkForPhaseEnding() {
        if (this.game.endPhaseRightNow) {
            this.game.endPhaseRightNow = false;
            this.complete();
            return;
        }

        if (this.game.omegaCard) {
            this.game.addMessage(
                '{0} played {1} which has Omega, ending this step',
                this.game.activePlayer,
                this.game.omegaCard
            );
            this.complete();
        }
    }

    continue() {
        this.game.loopGuard.reset();
        return super.continue();
    }

    activePrompt() {
        const buttons = [{ text: 'End Turn', arg: 'done' }];

        return {
            menuTitle: 'Choose a card to play, discard or use',
            buttons: buttons,
            promptTitle: 'Play phase',
            actionWindow: true
        };
    }

    waitingPrompt() {
        return { menuTitle: 'Waiting for opponent' };
    }

    hasAvailableProphecies(player) {
        return player.prophecyCards.some((prophecyCard) =>
            player.canActivateProphecy(prophecyCard)
        );
    }

    menuCommand(player, choice) {
        if (choice === 'manual') {
            this.game.promptForSelect(this.game.activePlayer, {
                source: 'Manual Action',
                activePromptTitle: 'Which ability are you using?',
                location: 'any',
                controller: 'self',
                cardCondition: (card) => !card.facedown,
                onSelect: (player, card) => {
                    this.game.addMessage("{0} uses {1}'s ability", player, card);
                    return true;
                }
            });
            return true;
        }

        if (choice === 'done') {
            const cards = player.cardsInPlay.concat(player.hand);
            const hasPlayableCards = cards.some((card) => card.getLegalActions(player).length > 0);
            const hasAvailableProphecies = this.hasAvailableProphecies(player);

            if (hasPlayableCards || hasAvailableProphecies) {
                this.game.promptWithHandlerMenu(player, {
                    source: 'End Turn',
                    activePromptTitle: 'Are you sure you want to end your turn?',
                    choices: ['Yes', 'No'],
                    handlers: [() => this.complete(), () => true]
                });
            } else {
                this.complete();
            }

            return true;
        }
    }
}

module.exports = ActionWindow;
