describe('time limit', function () {
    const alertTypes = (game) =>
        game.gameChat.messages.flatMap(({ message }) => message.alert?.type ?? []);

    beforeEach(function () {
        this.setupTest({
            player1: { house: 'untamed', inPlay: ['dust-pixie'] },
            player2: { inPlay: ['troll'] }
        });
        this.game.useGameTimeLimit = true;
        this.game.timeLimit.timeLimitInMinutes = 1;
        this.game.timeLimit.startTimer();
        this.game.timeLimit.timeLimitStartedAt = new Date(Date.now() - 2 * 60 * 1000);
    });

    afterEach(function () {
        this.game.timeLimit.stopTimer();
    });

    it('calls time when it runs out during the game', function () {
        this.game.timeLimit.checkForTimeLimitReached();
        expect(this.game.timeLimit.isTimeLimitReached).toBe(true);
        expect(alertTypes(this.game)).toContain('warning');
    });

    it('does not call time once the game has been won', function () {
        this.game.recordWinner(this.player1.player, 'keys');
        this.game.timeLimit.checkForTimeLimitReached();
        expect(this.game.timeLimit.isTimeLimitReached).toBe(false);
        expect(this.game.timeLimit.timer).toBeUndefined();
        expect(alertTypes(this.game)).not.toContain('warning');
    });
});
