const BaseCardSelector = require('./BaseCardSelector.js');

class UnlimitedCardSelector extends BaseCardSelector {
    hasEnoughSelected() {
        return true;
    }

    hasReachedLimit() {
        return false;
    }

    selectionToggle() {
        return this.plainToggle();
    }

    hasEnoughTargets() {
        return true;
    }
}

module.exports = UnlimitedCardSelector;
