class PlayerPromptState {
    constructor(player) {
        this.player = player;
        this.selectCard = false;
        this.selectOrder = false;
        this.selectToggle = undefined;
        this.menuTitle = '';
        this.promptTitle = '';
        this.buttons = [];
        this.controls = [];
        this.promptId = undefined;
        this.actionWindow = false;

        this.selectableCards = [];
        this.cardDamage = {};
        this.selectedCards = [];
        this.promptedPiles = [];
    }

    setSelectedCards(cards) {
        this.selectedCards = cards;
    }

    clearSelectedCards() {
        this.selectedCards = [];
    }

    setSelectableCards(cards) {
        this.selectableCards = cards;
    }

    clearSelectableCards() {
        this.selectableCards = [];
    }

    setPromptedPiles(piles) {
        this.promptedPiles = piles;
    }

    clearPromptedPiles() {
        this.promptedPiles = [];
    }

    setPrompt(prompt) {
        this.selectCard = prompt.selectCard || false;
        this.selectOrder = prompt.selectOrder || false;
        this.selectToggle = prompt.selectToggle;
        this.cardDamage = prompt.cardDamage || {};
        this.menuTitle = prompt.menuTitle || '';
        this.promptTitle = prompt.promptTitle;
        this.buttons = (prompt.buttons || []).map((button) => {
            if (button.card) {
                const { card, ...properties } = button;
                return Object.assign(
                    { text: card.name, arg: card.uuid, card: card.getShortSummary() },
                    properties
                );
            }

            return button;
        });
        this.controls = prompt.controls || [];
        this.promptId = prompt.promptId;
        this.actionWindow = !!prompt.actionWindow;
    }

    cancelPrompt() {
        this.selectCard = false;
        this.selectToggle = undefined;
        this.cardDamage = {};
        this.menuTitle = '';
        this.buttons = [];
        this.controls = [];
        this.promptedPiles = [];
        this.promptId = undefined;
        this.actionWindow = false;
    }

    getCardSelectionState(card) {
        const selectable = this.selectableCards.includes(card);
        let pseudoDamage = 0;
        if (this.cardDamage[card.uuid]) {
            pseudoDamage += this.cardDamage[card.uuid].damage || 0;
            pseudoDamage += this.cardDamage[card.uuid].splash || 0;
        }
        const index = this.selectedCards ? this.selectedCards.indexOf(card) : -1;
        return {
            order: this.selectOrder && index !== -1 ? index + 1 : undefined,
            selected: index !== -1,
            selectable: selectable,
            unselectable: !selectable && this.selectCard,
            pseudoDamage: card.warded ? 0 : pseudoDamage,
            wardBroken: pseudoDamage > 0 && card.warded
        };
    }

    getState() {
        return {
            selectCard: this.selectCard,
            selectOrder: this.selectOrder,
            selectToggle: this.selectToggle,
            menuTitle: this.menuTitle,
            promptTitle: this.promptTitle,
            buttons: this.buttons,
            controls: this.controls,
            promptedPiles: this.promptedPiles,
            promptId: this.promptId
        };
    }
}

module.exports = PlayerPromptState;
