describe('A player in the game state', function () {
    beforeEach(function () {
        this.setupTest({
            player1: { house: 'brobnar', inPlay: ['troll'] },
            player2: { inPlay: ['krump'] }
        });
        this.player1.player.user.settings = {
            customBackgroundUrl: '/api/backgrounds/secret',
            hud: { cards: 1.2 }
        };
    });

    it('carries none of their account settings, for anyone', function () {
        for (const viewer of [this.player1.player, this.player2.player]) {
            const user = this.player1.player.getState(viewer).user;
            expect(user.settings).toBeUndefined();
            expect(user.username).toBe('player1');
        }
    });
});
