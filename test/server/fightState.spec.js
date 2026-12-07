describe('fights in the game state', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                inPlay: ['troll', 'krump']
            },
            player2: {
                inPlay: ['mighty-tiger', 'hunting-witch']
            }
        });
    });

    it('names the attacker and defender of each fight', function () {
        this.player1.fightWith(this.troll, this.mightyTiger);

        expect(this.game.getState(this.player1.name).fights).toEqual([
            { id: 1, attacker: this.troll.uuid, defender: this.mightyTiger.uuid }
        ]);
    });

    it('numbers fights in order', function () {
        this.player1.fightWith(this.troll, this.mightyTiger);
        this.player1.fightWith(this.krump, this.huntingWitch);

        expect(this.game.getState(this.player1.name).fights.map((fight) => fight.id)).toEqual([
            1, 2
        ]);
    });
});
