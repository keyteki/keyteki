describe('An upgrade being attached', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'sanctum',
                inPlay: ['sequis'],
                hand: ['armageddon-cloak']
            },
            player2: {
                inPlay: ['troll']
            }
        });
        this.opponentsView = () => this.armageddonCloak.getSummary(this.player2.player, false);
    });

    it('is shown facedown to the opponent while its creature is chosen, as it can be cancelled', function () {
        expect(this.opponentsView().facedown).toBe(true);
        this.player1.clickCard(this.armageddonCloak, 'hand');
        this.player1.clickPrompt('Play this upgrade');
        expect(this.player1).toHavePrompt('Choose a creature to attach this upgrade to');
        expect(this.opponentsView().facedown).toBe(true);
        expect(this.opponentsView().name).toBeUndefined();
        expect(this.opponentsView().beingAttached).toBe(true);
        expect(this.armageddonCloak.getSummary(this.player1.player, false).facedown).toBe(false);
        this.player1.clickCard(this.sequis, 'play area');
        expect(this.armageddonCloak.location).toBe('play area');
        expect(this.game.pendingAttachments.size).toBe(0);
        expect(this.opponentsView().beingAttached).toBe(false);
    });

    it('is hidden again when cancelled', function () {
        this.player1.clickCard(this.armageddonCloak, 'hand');
        this.player1.clickPrompt('Play this upgrade');
        this.player1.clickPrompt('Cancel');
        expect(this.armageddonCloak.location).toBe('hand');
        expect(this.game.pendingAttachments.size).toBe(0);
        expect(this.opponentsView().facedown).toBe(true);
    });
});
