describe('Turn Messages', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'logos',
                hand: [],
                archives: ['batdrone', 'dextre']
            }
        });
    });

    it('should announce the first turn', function () {
        const announcements = this.game.gameChat.messages.filter(
            ({ message }) => message.alert?.type === 'startofturn'
        );
        const turns = announcements.map(({ message }) => JSON.stringify(message));
        expect(turns.filter((turn) => turn.includes('Turn 1 - ')).length).toBe(2);
        expect(turns[0]).toContain('Turn 1 - ');
    });

    it('should log how many cards are taken from archives', function () {
        this.player1.endTurn();
        this.player2.clickPrompt(this.player2.currentButtons[0]);
        this.player2.endTurn();
        this.player1.clickPrompt('logos');
        this.player1.clickPrompt('Yes');
        expect(this).toHaveRecentChatMessage(
            'player1 moves all 2 cards in their archives to their hand'
        );
    });
});
