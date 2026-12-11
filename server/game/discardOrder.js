class DiscardOrder {
    constructor(game) {
        this.game = game;
        this.batches = [];
        this.enabled = true;
    }

    startBatch() {
        const batch = [];
        this.batches.push(batch);
        return batch;
    }

    record(player, cards) {
        const batch = this.batches[this.batches.length - 1];
        if (!batch) {
            return;
        }

        for (const group of batch) {
            group.cards = group.cards.filter((card) => !cards.includes(card));
        }

        batch.splice(0, batch.length, ...batch.filter((group) => group.cards.length > 0));
        batch.push({ player, cards });
    }

    endBatch(batch) {
        const index = this.batches.indexOf(batch);
        if (index === -1) {
            return;
        }

        this.batches.splice(index);

        const players = this.game
            .getPlayers()
            .sort((a, b) => (b === this.game.activePlayer) - (a === this.game.activePlayer));
        for (const player of players) {
            const groups = batch.filter(
                (group) =>
                    group.player === player &&
                    group.cards.every((card) => player.discard.includes(card))
            );
            if (this.enabled && groups.length > 1) {
                this.promptForOrder(player, groups);
            }
        }
    }

    promptForOrder(player, groups) {
        const groupOf = new Map(groups.map((group) => [group.cards[0], group]));

        this.game.promptForSelect(player, {
            activePromptTitle: 'Choose the order of your discard pile, starting with the top card',
            mode: 'exactly',
            numCards: groups.length,
            ordered: true,
            optional: true,
            allOrNone: true,
            location: 'discard',
            controller: 'self',
            cardCondition: (card) => groupOf.has(card),
            onSelect: (player, cards) => {
                const ordered = cards.flatMap((card) => groupOf.get(card).cards);
                if (ordered.some((card) => !player.discard.includes(card))) {
                    return true;
                }

                const slots = ordered
                    .map((card) => player.discard.indexOf(card))
                    .sort((a, b) => a - b);
                slots.forEach((slot, index) => (player.discard[slot] = ordered[index]));
                this.game.addMessage(
                    '{0} chooses the order of their discard pile, from the top: {1}',
                    player,
                    cards
                );
                return true;
            }
        });
    }
}

module.exports = DiscardOrder;
