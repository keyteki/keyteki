const AbilityContext = require('../AbilityContext.js');
const CardSelector = require('../CardSelector.js');
const EffectSource = require('../EffectSource.js');
const UiPrompt = require('./uiprompt.js');
const Optional = require('../optional.js');

/**
 * General purpose prompt that asks the user to select 1 or more cards.
 *
 * The properties option object has the following properties:
 * numCards           - an integer specifying the number of cards the player
 *                      must select. Set to 0 if there is no limit on the num
 *                      of cards that can be selected.
 * multiSelect        - boolean that ensures that the selected cards are sent as
 *                      an array, even if the numCards limit is 1.
 * buttons            - array of buttons for the prompt.
 * activePromptTitle  - the title that should be used in the prompt for the
 *                      choosing player.
 * waitingPromptTitle - the title that should be used in the prompt for the
 *                      opponent players.
 * maxStat            - a function that returns the maximum value that cards
 *                      selected by the prompt cannot exceed. If not specified,
 *                      then no stat limiting is done on the prompt.
 * cardStat           - a function that takes a card and returns a stat value.
 *                      Used for prompts that have a maximum stat value.
 * cardCondition      - a function that takes a card and should return a boolean
 *                      on whether that card is elligible to be selected.
 * cardType           - a string or array of strings listing which types of
 *                      cards can be selected. Defaults to the list of draw
 *                      card types.
 * onSelect           - a callback that is called once all cards have been
 *                      selected. On single card prompts this is called as soon
 *                      as an elligible card is clicked. On multi-select prompts
 *                      it is called when the done button is clicked. If the
 *                      callback does not return true, the prompt is not marked
 *                      as complete.
 * onMenuCommand      - a callback that is called when one of the additional
 *                      buttons is clicked.
 * onCancel           - a callback that is called when the player clicks the
 *                      done button without selecting any cards.
 * source             - what is at the origin of the user prompt, usually a card;
 *                      used to provide a default waitingPromptTitle, if missing
 * gameAction         - a GameAction object representing the game action to be checked on
 *                      target cards.
 * ordered            - an optional boolean indicating whether or not to display
 *                      the order of the selection during the prompt.
 * allOrNone          - with optional, Done only cancels with nothing selected,
 *                      and can't be pressed part way through a selection.
 */
class SelectCardPrompt extends UiPrompt {
    constructor(game, choosingPlayer, properties) {
        super(game);

        this.choosingPlayer = choosingPlayer;

        if (properties.source) {
            if (typeof properties.source === 'string') {
                this.promptTitle = properties.source;
            } else {
                this.source = properties.source;
                this.promptTitle = properties.source.name;
            }
        }

        const generatingEffectSource = this.game.getEffectSource(properties.context);

        this.source =
            this.source ||
            generatingEffectSource ||
            (properties.context && properties.context.source) ||
            new EffectSource(game);
        this.promptTitle = this.promptTitle || this.source.name;

        this.properties = properties;
        this.context =
            properties.context ||
            new AbilityContext({ game: game, player: choosingPlayer, source: this.source });
        this.properties = Object.assign({}, this.defaultProperties(), this.properties);
        if (properties.gameAction) {
            if (!Array.isArray(properties.gameAction)) {
                this.properties.gameAction = [properties.gameAction];
            }

            const cardCondition = this.properties.cardCondition;
            this.properties.cardCondition = (card, context) => {
                const x =
                    cardCondition(card, context) &&
                    this.properties.gameAction.some((gameAction) =>
                        gameAction.canAffect(card, context)
                    );
                return x;
            };
        }

        this.selector = properties.selector || CardSelector.for(this.properties);
        this.selectedCards = [];
        this.revealTargets = properties.revealTargets;
        this.revealFunc = null;
        this.savePreviouslySelectedCards();
    }

    defaultProperties() {
        return {
            waitingPromptTitle: 'Waiting for opponent',
            buttons: [],
            controls: this.getDefaultControls(),
            selectCard: true,
            cardCondition: () => true,
            onSelect: () => true,
            onMenuCommand: () => true,
            onCancel: () => true
        };
    }

    getDefaultControls() {
        let targets = this.context.targets ? Object.values(this.context.targets) : [];
        targets = targets.reduce((array, target) => array.concat(target), []);
        if (targets.length === 0) {
            if (this.context.subject) {
                targets = [this.context.subject];
            } else if (this.context.event && this.context.event.card) {
                targets = [this.context.event.card];
            }
        }

        return [
            {
                type: 'targeting',
                source: this.source.getShortSummary(),
                targets: targets.map((target) => target.getShortSummary())
            }
        ];
    }

    savePreviouslySelectedCards() {
        this.previouslySelectedCards = this.choosingPlayer.selectedCards;
        this.choosingPlayer.clearSelectedCards();
    }

    continue() {
        if (!this.isComplete()) {
            this.highlightSelectableCards();
        }

        return super.continue();
    }

    highlightSelectableCards() {
        const allCards = this.selector.findPossibleCards(this.context);
        this.choosingPlayer.setSelectableCards(this.selector.getAllLegalTargets(this.context));
        this.choosingPlayer.setPromptedPiles(this.getPromptedPiles());

        if (this.revealTargets && !this.revealFunc) {
            this.revealFunc = (card, player) =>
                player === this.choosingPlayer && allCards.includes(card);
            this.game.cardVisibility.addRule(this.revealFunc);
        }
    }

    getPromptedPiles() {
        const pileLocations = ['hand', 'discard', 'archives', 'purged', 'deck'];
        const locations = (this.selector.location || []).filter((loc) =>
            pileLocations.includes(loc)
        );
        if (locations.length === 0) {
            return [];
        }
        const controllers =
            this.selector.controller === 'any' ? ['self', 'opponent'] : [this.selector.controller];
        const piles = [];
        for (const location of locations) {
            for (const controller of controllers) {
                piles.push({ location, controller });
            }
        }

        if (this.revealTargets || piles.length < 2) {
            return piles;
        }

        const legalTargets = this.selector.getAllLegalTargets(this.context);
        const pilesWithTargets = piles.filter((pile) =>
            legalTargets.some(
                (card) =>
                    card.location === pile.location &&
                    (card.controller === this.context.player) === (pile.controller === 'self')
            )
        );
        return pilesWithTargets.length > 0 ? pilesWithTargets : piles;
    }

    activeCondition(player) {
        return player === this.choosingPlayer;
    }

    activePrompt() {
        let buttons = this.properties.buttons;
        if (
            Optional.EvalOptional(this.context, this.properties.optional) ||
            (!this.selector.automaticFireOnSelect(this.context) && this.hasEnoughSelected())
        ) {
            if (buttons.every((button) => button.text !== 'Done')) {
                buttons = [{ text: 'Done', arg: 'done' }].concat(buttons);
            }
        }

        if (
            this.properties.allOrNone &&
            this.selectedCards.length > 0 &&
            !this.hasEnoughSelected()
        ) {
            buttons = buttons.map((button) =>
                button.arg === 'done' ? { ...button, disabled: true } : button
            );
        }

        if (this.game.manualMode && !buttons.some((button) => button.arg === 'cancel')) {
            buttons = buttons.concat({ text: 'Cancel Prompt', arg: 'cancel' });
        }

        return {
            selectCard: this.properties.selectCard,
            selectRing: true,
            selectOrder: this.properties.ordered,
            selectToggle:
                this.selector.automaticFireOnSelect(this.context) || this.properties.onCardToggle
                    ? undefined
                    : this.selector.selectionToggle(this.context),
            menuTitle:
                this.properties.activePromptTitle ||
                this.selector.defaultActivePromptTitle(this.context),
            buttons: buttons,
            promptTitle: this.promptTitle,
            controls: this.properties.controls
        };
    }

    hasEnoughSelected() {
        return (
            this.selector.hasEnoughSelected(this.selectedCards, this.context) ||
            this.selector
                .getAllLegalTargets(this.context)
                .every((card) => this.selectedCards.includes(card))
        );
    }

    waitingPrompt() {
        return { menuTitle: this.properties.waitingPromptTitle || 'Waiting for opponent' };
    }

    onCardClicked(player, card) {
        if (player !== this.choosingPlayer) {
            return false;
        }

        if (!this.checkCardCondition(card)) {
            return false;
        }

        if (!this.selectCard(card)) {
            return false;
        }

        if (
            this.selector.automaticFireOnSelect(this.context) &&
            this.selector.hasReachedLimit(this.selectedCards, this.context)
        ) {
            this.fireOnSelect();
        }
    }

    checkCardCondition(card) {
        // Always allow a card to be unselected
        if (this.selectedCards.includes(card)) {
            return true;
        }

        return (
            this.selector.canTarget(card, this.context) &&
            !this.selector.wouldExceedLimit(this.selectedCards, card) &&
            this.selector.canAddCardToSelection(this.selectedCards, card)
        );
    }

    selectCard(card) {
        if (
            this.selector.hasReachedLimit(this.selectedCards, this.context) &&
            !this.selectedCards.includes(card)
        ) {
            return false;
        }

        if (!this.selectedCards.includes(card)) {
            this.selectedCards.push(card);
        } else {
            this.selectedCards = this.selectedCards.filter((c) => c !== card);
        }

        this.choosingPlayer.setSelectedCards(this.selectedCards);

        if (this.properties.onCardToggle) {
            this.properties.onCardToggle(this.choosingPlayer, card);
        }

        return true;
    }

    fireOnSelect() {
        const cardParam = this.selector.formatSelectParam(this.selectedCards);
        if (this.properties.onSelect(this.choosingPlayer, cardParam)) {
            this.complete();
            return true;
        }

        this.clearSelection();
        return false;
    }

    menuCommand(player, arg) {
        if (
            arg === 'done' &&
            this.properties.allOrNone &&
            this.selectedCards.length > 0 &&
            !this.hasEnoughSelected()
        ) {
            return false;
        }

        if (
            arg === 'cancel' ||
            (arg === 'done' &&
                Optional.EvalOptional(this.context, this.properties.optional) &&
                (this.selectedCards.length === 0 || !this.hasEnoughSelected()))
        ) {
            this.cancelStep();
            return true;
        } else if (arg === 'done' && this.hasEnoughSelected()) {
            return this.fireOnSelect();
        } else if (this.properties.onMenuCommand(player, arg)) {
            this.complete();
            return true;
        }

        return false;
    }

    cancelStep() {
        this.properties.onCancel(this.choosingPlayer);
        this.complete();
    }

    complete() {
        this.clearSelection();
        return super.complete();
    }

    clearSelection() {
        this.selectedCards = [];
        this.choosingPlayer.clearSelectedCards();
        this.choosingPlayer.clearSelectableCards();
        this.choosingPlayer.clearPromptedPiles();

        // Restore previous selections.
        this.choosingPlayer.setSelectedCards(this.previouslySelectedCards);

        if (this.revealTargets && this.revealFunc) {
            this.game.cardVisibility.removeRule(this.revealFunc);
            this.revealFunc = null;
        }
    }
}

module.exports = SelectCardPrompt;
