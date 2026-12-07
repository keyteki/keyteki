describe('Cards that can be used', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                inPlay: ['troll', 'dust-pixie'],
                hand: ['punch']
            },
            player2: {
                inPlay: ['krump', 'lamindra']
            }
        });
        this.summaryFor = (card, player) => card.getSummary(player.player, false);
    });

    it('are marked for the active player, theirs and their opponent’s', function () {
        expect(this.summaryFor(this.troll, this.player1).canPlay).toBe(true);
        expect(this.summaryFor(this.punch, this.player1).canPlay).toBe(true);
        expect(this.summaryFor(this.dustPixie, this.player1).canPlay).toBe(false);
        expect(this.summaryFor(this.krump, this.player1).canPlay).toBe(false);
        expect(this.summaryFor(this.lamindra, this.player1).canPlay).toBe(false);
    });

    it('are not marked while a prompt other than the play phase is open', function () {
        this.player1.play(this.punch);
        expect(this.player1).toHavePrompt('Punch');
        expect(this.summaryFor(this.troll, this.player1).canPlay).toBeUndefined();
        expect(this.summaryFor(this.troll, this.player1).uses).toBeUndefined();
        this.player1.clickCard(this.krump);
        expect(this.summaryFor(this.troll, this.player1).canPlay).toBe(true);
    });

    it('are not marked for the player waiting for their turn', function () {
        expect(this.summaryFor(this.krump, this.player2).canPlay).toBe(false);
        expect(this.summaryFor(this.troll, this.player2).canPlay).toBe(false);
    });
});
