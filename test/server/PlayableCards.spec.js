describe('Cards that can be used', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                inPlay: ['troll', 'dust-pixie'],
                hand: ['punch', 'anger', 'ganger-chieftain', 'niffle-ape']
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

    it('stay marked in hand while another hand card’s play prompt is open', function () {
        this.player1.clickCard(this.punch);
        expect(this.player1).toHavePromptButton('Cancel');
        expect(this.summaryFor(this.anger, this.player1).canPlay).toBe(true);
        expect(this.summaryFor(this.punch, this.player1).canPlay).toBeUndefined();
        expect(this.summaryFor(this.troll, this.player1).canPlay).toBeUndefined();
    });

    it('can be dropped from hand while another hand card’s play prompt is open', function () {
        this.player1.clickCard(this.punch);
        expect(this.player1).toHavePromptButton('Cancel');
        this.game.drop('player1', this.gangerChieftain.uuid, 'hand', 'play area', 'right');
        this.game.continue();
        expect(this.gangerChieftain.location).toBe('play area');
    });

    it('keep another hand card’s play prompt when dropped where they can’t go', function () {
        this.player1.clickCard(this.punch);
        expect(this.player1).toHavePromptButton('Cancel');
        this.game.drop('player1', this.niffleApe.uuid, 'hand', 'play area', 'right');
        this.game.continue();
        expect(this.player1).toHavePromptButton('Cancel');
        this.game.drop('player1', this.niffleApe.uuid, 'hand', 'discard');
        this.game.continue();
        expect(this.player1).toHavePromptButton('Cancel');
        expect(this.niffleApe.location).toBe('hand');
    });

    it('can be discarded from hand while another hand card’s play prompt is open', function () {
        this.player1.clickCard(this.punch);
        expect(this.player1).toHavePromptButton('Cancel');
        this.game.drop('player1', this.anger.uuid, 'hand', 'discard');
        this.game.continue();
        expect(this.anger.location).toBe('discard');
        expect(this.punch.location).toBe('hand');
    });

    it('are not marked for the player waiting for their turn', function () {
        expect(this.summaryFor(this.krump, this.player2).canPlay).toBe(false);
        expect(this.summaryFor(this.troll, this.player2).canPlay).toBe(false);
    });
});
