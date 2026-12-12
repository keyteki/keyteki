/*eslint no-console:0 */

const Constants = require('../../server/constants');
const { matchCardByNameAndPack } = require('./cardutil.js');
const { detectBinary } = require('../../server/util');

class PlayerInteractionWrapper {
    constructor(game, player) {
        this.game = game;
        this.player = player;

        player.noTimer = true;
    }

    get name() {
        return this.player.name;
    }

    get amber() {
        return this.player.amber;
    }

    set amber(newValue) {
        if (newValue >= 0) {
            this.player.amber = newValue;
        }
    }

    get chains() {
        return this.player.chains;
    }

    set chains(newValue) {
        if (newValue > 0) {
            this.player.chains = newValue;
        }
    }

    get keys() {
        return this.player.keys;
    }

    set keys(newValue) {
        this.player.keys = {
            red: newValue?.red ?? false,
            blue: newValue?.blue ?? false,
            yellow: newValue?.yellow ?? false
        };
        this.game.continue();
        this.checkUnserializableGameState();
    }

    get hand() {
        return this.player.hand;
    }

    /**
     * Sets the player's hand to contain the specified cards. Moves cards between
     * hand and conflict deck
     * @param {String|DrawCard)[]} [cards] - a list of card names, ids or objects
     */
    set hand(cards = []) {
        //Move all cards in hand to the deck
        const cardsInHand = this.hand;
        for (const card of cardsInHand) {
            this.moveCard(card, 'deck');
        }
        cards = this.mixedListToCardList(cards, 'deck');
        for (const card of cards) {
            this.moveCard(card, 'hand');
        }
    }

    /**
     * Gets all cards in play for a player
     * @return {DrawCard[]} - List of player's cards currently in play
     */
    get inPlay() {
        return this.player.cardsInPlay;
    }

    /**
     * List of objects describing characters in play and any upgrades:
     * Either as Object:
     * {
     *    card: String,
     *    fate: Integer,
     *    honor: 'honored' or 'dishonored',
     *    bowed: Boolean
     *    covert: Boolean,
     *    upgrades: String[]
     *  }
     * or String containing name or id of the card
     * @param {(Object|String)[]} newState - list of cards in play and their states
     */
    set inPlay(newState = []) {
        // First, move all cards in play back to the appropriate decks
        for (const card of this.inPlay) {
            this.moveCard(card, 'deck');
        }
        // Set up each of the cards
        for (let card of newState) {
            if (typeof card === 'string') {
                if (card.includes(':')) {
                    if (!card.startsWith(this.token + ':')) {
                        throw new Error(
                            `Token "${card}" missing its versus card id as "token:versus"`
                        );
                    }
                    const versusCard = this.deck.find((c) => c.id === card.split(':')[1]);
                    this.player.deck = [versusCard].concat(
                        this.deck.filter((c) => c !== versusCard)
                    );
                    card = this.makeTokenCreature();
                    if (!card.isToken()) {
                        throw new Error(`Card "${card.id}" did not become a token`);
                    }
                } else {
                    card = this.findCardByName(card, 'deck');
                    this.moveCard(card, 'play area');
                }
            }
            card.exhausted = false;
        }
    }

    get deck() {
        return this.player.deck;
    }

    /**
     * Sets the contents of the deck
     * @param {String[]} newContents - list of names or cards to be put in deck
     */
    set deck(newContents = []) {
        // Clear the deck
        this.player.deck = [];

        // Add cards in reverse order so first card ends up on top
        const cards = this.mixedListToCardList(newContents, 'discard');
        for (const card of [...cards].reverse()) {
            this.moveCard(card, 'deck');
        }
    }

    /**
     * Sets the contents of the conflict discard pile
     * @param {String[]} newContents - list of names of cards to be put in conflict discard
     */
    set discard(newContents = []) {
        //  Move cards to the deck
        for (const card of this.discard) {
            this.moveCard(card, 'deck');
        }
        // Move cards to the discard in reverse order
        // (helps with referring to cards by index)
        for (const name of [...newContents].reverse()) {
            const card = this.findCardByName(name, 'deck');
            this.moveCard(card, 'discard');
        }
    }

    get discard() {
        return this.player.discard;
    }

    set archives(newContents = []) {
        const cardsInArchives = this.archives;
        for (const card of cardsInArchives) {
            this.moveCard(card, 'deck');
        }
        const cards = this.mixedListToCardList(newContents, 'deck');
        for (const card of cards) {
            this.moveCard(card, 'archives');
        }
    }

    get archives() {
        return this.player.archives;
    }

    get purged() {
        return this.player.purged;
    }

    get opponent() {
        return this.player.opponent;
    }

    isTideHigh() {
        return this.player.isTideHigh();
    }

    isTideLow() {
        return this.player.isTideLow();
    }

    isTideNeutral() {
        return !this.isTideHigh() && !this.isTideLow();
    }

    /**
     * Raises the tide and gain 3 chains
     */
    raiseTide() {
        this.game.clickTide(this.player.name);
        this.game.continue();
        this.checkUnserializableGameState();
        this.clickPrompt('Yes');
    }

    /**
     * Lowers the tide level without affect player's stats.
     */
    lowerTide() {
        this.game.changeTide(this.player, Constants.Tide.LOW);
        this.game.checkGameState(true);
    }

    /**
     * Reset the tide level without affect player's stats.
     */
    resetTide() {
        this.game.changeTide(this.player, Constants.Tide.NEUTRAL);
        this.game.checkGameState(true);
    }

    activateProphecy(prophecyCard, fateCard) {
        this.game.clickProphecy(this.player.name, prophecyCard.uuid);
        this.game.continue();
        this.checkUnserializableGameState();
        this.clickPrompt('Yes');
        this.clickCard(fateCard);
        this.game.checkGameState(true);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    executeCommand(command) {
        const args = command.split(' ');
        if (this.game.chatCommands.executeCommand(this.player, args[0], args)) {
            this.game.checkGameState(true);
            this.game.continue();
            this.checkUnserializableGameState();
            return true;
        }
        return false;
    }

    menuClick(card, command) {
        // Accept either a bare command string or a full menuItem object so
        // that tests can exercise commands that depend on extra fields
        // (e.g. `arg` for the dynamic takeChild manual-mode entries).
        const menuItem = typeof command === 'string' ? { command } : command;
        this.game.menuItemClick(this.player.name, card.uuid, menuItem);
        this.game.checkGameState(true);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    drop(card, target) {
        this.player.drop(card.uuid, card.location, target);
        this.game.checkGameState(true);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    replaceLocalizedValues(title) {
        if (title === null || title === undefined) {
            return null;
        }

        if (title.text === null || title.text === undefined) {
            return title;
        }

        let result = title.text;
        if (title.values) {
            for (const key in title.values) {
                result = result.replace('{{' + key + '}}', title.values[key]);
            }
        }

        return result;
    }

    currentPrompt() {
        const currentPrompt = this.player.currentPrompt();

        // Replace variable place holders
        const menuTitle = this.replaceLocalizedValues(currentPrompt.menuTitle);
        const promptTitle = this.replaceLocalizedValues(currentPrompt.promptTitle);

        currentPrompt.menuTitle = menuTitle;
        currentPrompt.promptTitle = promptTitle;
        return currentPrompt;
    }

    get currentButtons() {
        const buttons = this.currentPrompt().buttons.filter((button) => !button.disabled);
        return buttons.map((button) => this.replaceLocalizedValues(button));
    }

    /**
     * Lists cards selectable by the player during the action
     * @return {DrawCard[]} - selectable cards
     */
    get currentActionTargets() {
        return this.player.promptState.selectableCards;
    }

    /**
     * Lists cards currently selected by the player
     * @return {DrawCard[]} - selected cards
     */
    get selectedCards() {
        return this.player.promptState.selectedCards;
    }

    /**
     * Determines whether a player can initiate actions
     * @return {Boolean} - whether the player can initiate actions or has to wait
     */
    get canAct() {
        return !this.hasPrompt('Waiting for opponent to take an action or pass');
    }

    formatPrompt() {
        const prompt = this.currentPrompt();
        const selectableCards = this.currentActionTargets;

        if (!prompt) {
            return 'no prompt active';
        }

        return (
            prompt.menuTitle +
            '\n' +
            this.currentButtons.map((button) => '[ ' + button + ' ]').join('\n') +
            '\n' +
            selectableCards.map((c) => c.name).join('\n')
        );
    }

    findCardByName(name, locations = 'any', side) {
        return this.filterCardsByName(name, locations, side)[0];
    }

    /**
     * Filters all of a player's cards using the name and location of a card
     * @param {String} name - the name of the card
     * @param {String[]|String} [locations = 'any'] - locations in which to look for. 'provinces' = 'province 1', 'province 2', etc.
     * @param {?String} side - set to 'opponent' to search in opponent's cards
     */
    filterCardsByName(name, locations = 'any', side) {
        const matchFunc = matchCardByNameAndPack(name);
        // So that function can accept either lists or single locations
        if (locations !== 'any') {
            if (!Array.isArray(locations)) {
                locations = [locations];
            }
            // 'provinces' = ['province 1', 'province 2', etc.]
        }

        let cards;
        try {
            cards = this.filterCards(
                (card) =>
                    matchFunc(card.cardData) &&
                    (locations === 'any' || locations.includes(card.location)),
                side
            );
        } catch (e) {
            throw new Error(`Name: ${name}, Locations: ${locations}. Error thrown: ${e}`);
        }

        return cards;
    }

    findCard(condition, side) {
        return this.filterCards(condition, side)[0];
    }

    /**
     *   Filters cards by given condition
     *   @param {function(card: DrawCard)} condition - card matching function
     *   @param {String} [side] - set to 'opponent' to search in opponent's cards
     */
    filterCards(condition, side) {
        let player = this.player;
        if (side === 'opponent') {
            player = this.opponent;
        }

        const cards = player.allCards.filter(condition);
        if (cards.length === 0) {
            throw new Error(`Could not find any matching cards for ${player.name}`);
        }

        return cards;
    }

    putIntoPlay(card) {
        if (typeof card === 'string') {
            card = this.findCardByName(card);
        }

        if (card.location !== 'play area') {
            this.player.moveCard(card, 'play area');
        }

        card.facedown = false;
        return card;
    }

    /**
     * Makes a card a maverick of the specified house
     * @param {DrawCard} card - the card to make a maverick
     * @param {String} house - the house to maverick the card into
     */
    makeMaverick(card, house) {
        card.maverick = house;
        card.printedHouse = house;
    }

    hasPlayCreaturePrompt(menuTitle, creatureName) {
        const currentPrompt = this.currentPrompt();
        return (
            !!currentPrompt &&
            currentPrompt.menuTitle &&
            currentPrompt.menuTitle.toLowerCase() === menuTitle.toLowerCase() &&
            currentPrompt.promptTitle &&
            currentPrompt.promptTitle.toLowerCase() === creatureName.toLowerCase()
        );
    }

    hasPrompt(title) {
        const currentPrompt = this.currentPrompt();
        return (
            !!currentPrompt &&
            ((currentPrompt.menuTitle &&
                currentPrompt.menuTitle.toLowerCase() === title.toLowerCase()) ||
                (currentPrompt.promptTitle &&
                    currentPrompt.promptTitle.toLowerCase() === title.toLowerCase()))
        );
    }

    hasPromptImage(imageID) {
        const currentPrompt = this.currentPrompt();
        return (
            !!currentPrompt &&
            currentPrompt.controls &&
            currentPrompt.controls.some((c) => c.source.image === imageID)
        );
    }

    selectDeck(deck) {
        this.game.selectDeck(this.player.name, deck);
    }

    clickPrompt(text, num = 0) {
        text = text.toString();
        const currentPrompt = this.player.currentPrompt();
        const promptButtons = currentPrompt.buttons.filter(
            (button) =>
                !button.disabled &&
                this.replaceLocalizedValues(button).toString().toLowerCase() === text.toLowerCase()
        );

        if (!promptButtons || promptButtons.length <= num || !promptButtons[num]) {
            throw new Error(
                `Couldn't click on "${text}" for ${
                    this.player.name
                }. Current prompt is:\n${this.formatPrompt()}`
            );
        }

        this.game.menuButton(
            this.player.name,
            promptButtons[num].arg,
            promptButtons[num].uuid,
            promptButtons[num].method
        );
        this.game.continue();
        this.checkUnserializableGameState();
    }

    clickCard(card, location = 'any', side) {
        if (typeof card === 'string') {
            card = this.findCardByName(card, location, side);
        }

        this.game.cardClicked(this.player.name, card.uuid);
        this.game.continue();
        this.checkUnserializableGameState();
        return card;
    }

    clickMenu(card, menuText) {
        if (typeof card === 'string') {
            card = this.findCardByName(card);
        }

        const items = card.getMenu().filter((item) => item.text === menuText);

        if (items.length === 0) {
            throw new Error(`Card ${card.name} does not have a menu item "${menuText}"`);
        }

        this.game.menuItemClick(this.player.name, card.uuid, items[0]);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    selectTrait(trait) {
        const currentPrompt = this.player.currentPrompt();
        const promptControl = currentPrompt.controls.find(
            (control) => control.type.toString().toLowerCase() === 'trait-name'
        );

        if (!promptControl) {
            throw new Error(
                `Couldn't select a trait for ${
                    this.player.name
                }. Current prompt is:\n${this.formatPrompt()}`
            );
        }

        this.game.menuButton(this.player.name, trait, promptControl.uuid, promptControl.method);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    selectCardName(cardName) {
        const currentPrompt = this.player.currentPrompt();
        const promptControl = currentPrompt.controls.find(
            (control) => control.type.toString().toLowerCase() === 'card-name'
        );

        if (!promptControl) {
            throw new Error(
                `Couldn't select a card name for ${
                    this.player.name
                }. Current prompt is:\n${this.formatPrompt()}`
            );
        }

        this.game.menuButton(this.player.name, cardName, promptControl.uuid, promptControl.method);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    selectOption(option) {
        const currentPrompt = this.player.currentPrompt();
        const promptButton = currentPrompt.buttons.find((button) => button.arg === option);

        if (!promptButton) {
            throw new Error(
                `Couldn't select an option for ${
                    this.player.name
                }. Current prompt is:\n${this.formatPrompt()}`
            );
        }

        this.game.menuButton(this.player.name, option, promptButton.uuid, promptButton.method);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    endTurn() {
        if (this.currentPrompt().menuTitle !== 'Choose a card to play, discard or use') {
            throw new Error(`Cannot end turn now. Current prompt is:\n${this.formatPrompt()}`);
        }

        this.clickPrompt('End Turn');
        if (this.currentPrompt().menuTitle === 'Are you sure you want to end your turn?') {
            this.clickPrompt('Yes');
        }
    }

    dragCard(card, targetLocation) {
        this.game.drop(this.player.name, card.uuid, card.location, targetLocation);
        this.game.continue();
        this.checkUnserializableGameState();
    }

    /**
     * Moves cards between Locations
     * @param {String|DrawCard} card - card to be moved
     * @param {String} targetLocation - location where the card should be moved
     * @param {String | String[]} searchLocations - locations where to find the
     * card object, if card parameter is a String
     */
    moveCard(card, targetLocation, searchLocations = 'any') {
        if (typeof card === 'string') {
            card = this.mixedListToCardList([card], searchLocations)[0];
        }

        if (!this.player.isLegalLocationForCard(card, targetLocation.replace(' bottom', ''))) {
            throw new Error(
                `'${targetLocation}' is not a valid location to move ${card.type} '${card.name}'`
            );
        }

        this.player.moveCard(card, targetLocation);
        this.game.continue();
        return card;
    }

    /**
     * Player's action of passing priority
     */
    pass() {
        if (!this.canAct) {
            throw new Error(`${this.name} can't pass, because they don't have priority`);
        }

        this.clickPrompt('Pass');
    }

    checkActions(card) {
        console.log(card.getActions().map((action) => [action.title, action.meetsRequirements()]));
    }

    fightWith(creature, target) {
        if (
            creature.type !== 'creature' ||
            !this.hasPrompt('Choose a card to play, discard or use')
        ) {
            throw new Error(`${creature.name} cannot fight now`);
        }

        this.clickCard(creature);
        this.clickPrompt('Fight with this creature');
        if (target) {
            this.clickCard(target);
        }
    }

    reap(creature) {
        if (
            creature.type !== 'creature' ||
            !this.hasPrompt('Choose a card to play, discard or use')
        ) {
            throw new Error(`${creature.name} cannot reap now`);
        }

        this.clickCard(creature);
        this.clickPrompt('Reap with this creature');
    }

    play(card, left = false, deploy = false) {
        if (card.type === 'creature') {
            this.playCreature(card, left, deploy);
        } else if (card.type === 'artifact') {
            this.clickCard(card);
            this.clickPrompt('Play this artifact');
        } else if (card.type === 'action') {
            this.clickCard(card);
            this.clickPrompt('Play this action');
        }
    }

    useAction(card) {
        if (card.type !== 'creature' && card.type !== 'artifact') {
            throw new Error(`${card.name} cannot act`);
        }

        this.clickCard(card);
        this.clickPrompt("Use this card's Action ability");
    }

    useOmni(card) {
        if (card.type !== 'creature' && card.type !== 'artifact') {
            throw new Error(`${card.name} cannot act`);
        }

        this.clickCard(card);
        this.clickPrompt("Use this card's Omni ability");
    }

    playUpgrade(upgrade, target) {
        const card = this.clickCard(upgrade, 'hand');
        this.clickPrompt('Play this upgrade');
        this.clickCard(target, 'play area');
        return card;
    }

    playCreature(card, left = false, deploy = false) {
        if (typeof card === 'string') {
            card = this.findCardByName(card, 'hand');
        }

        this.clickCard(card, 'hand');
        this.clickPrompt('Play this creature');
        if (
            this.hasPlayCreaturePrompt(
                'Which flank do you want to place this creature on?',
                card.name
            )
        ) {
            if (left && deploy) {
                this.clickPrompt('Deploy Left');
            } else if (left && !deploy) {
                this.clickPrompt('Left');
            } else if (!left && deploy) {
                this.clickPrompt('Deploy Right');
            } else {
                this.clickPrompt('Right');
            }
        }

        return card;
    }

    scrap(card) {
        this.clickCard(card);
        this.clickPrompt('Discard this card');
    }

    /**
     * Converts a mixed list of card objects and card names to a list of card objects
     * @param {(DrawCard|String)[]} mixed - mixed list of cards and names or ids
     * @param {String[]|String} locations - list of locations to get card objects from
     */
    mixedListToCardList(mixed, locations = 'any') {
        if (!mixed) {
            return [];
        }

        // Yank all the non-string cards
        const cardList = mixed.filter((card) => typeof card !== 'string');
        mixed = mixed.filter((card) => typeof card === 'string');
        // Find cards objects for the rest
        for (const card of mixed) {
            //Find only those cards that aren't already in the list
            const cardObject = this.filterCardsByName(card, locations).find(
                (card) => !cardList.includes(card)
            );
            if (!cardObject) {
                throw new Error(`Could not find card named ${card}`);
            }

            cardList.push(cardObject);
        }

        return cardList;
    }

    checkUnserializableGameState() {
        const state = this.game.getState(this.player.name);
        const results = detectBinary(state);

        if (results.length !== 0) {
            throw new Error(
                'Unable to serialize game state back to client:\n' + JSON.stringify(results)
            );
        }
    }

    forgeKey(color) {
        if (this.hasPrompt('Which key would you like to forge?')) {
            this.clickPrompt(color);
        } else {
            throw new Error(`${this.name} does not have a forge key prompt`);
        }
    }

    unforgeKey(color) {
        if (this.hasPrompt('Which key would you like to unforge?')) {
            this.clickPrompt(color);
        } else {
            throw new Error(`${this.name} does not have an unforge key prompt`);
        }
    }

    getForgedKeys() {
        return this.player.getForgedKeys();
    }

    makeTokenCreature() {
        const card = this.player.deck[0];
        this.game.actions
            .makeTokenCreature({
                target: card,
                deployIndex: this.inPlay.length
            })
            .resolve(card, this.game.getFrameworkContext(this.player));

        this.game.continue();
        this.checkUnserializableGameState();

        return card;
    }
}

module.exports = PlayerInteractionWrapper;
