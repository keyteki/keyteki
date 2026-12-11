describe('Monsquito', function () {
    describe("Monsquito's ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    inPlay: ['monsquito', 'alaka']
                },
                player2: {
                    inPlay: ['flaxia', 'dust-pixie']
                }
            });
        });

        it('heals after fighting', function () {
            this.player1.fightWith(this.monsquito, this.dustPixie);
            expect(this.dustPixie.location).toBe('discard');
            expect(this.monsquito.damage).toBe(0);
            expect(this.monsquito.location).toBe('play area');
        });

        it('heals all damage after fighting', function () {
            this.monsquito.damage = 1;
            this.player1.fightWith(this.monsquito, this.dustPixie);
            expect(this.dustPixie.location).toBe('discard');
            expect(this.monsquito.damage).toBe(0);
            expect(this.monsquito.location).toBe('play area');
        });

        it('does not heal after fighting when it dies', function () {
            this.player1.fightWith(this.monsquito, this.flaxia);
            expect(this.flaxia.location).toBe('play area');
            expect(this.monsquito.location).toBe('discard');
            expect(this.player1).isReadyToTakeAction();
        });

        it('deals 2 damage to a creature after fighting', function () {
            this.player1.fightWith(this.monsquito, this.dustPixie);
            expect(this.player1).toBeAbleToSelect(this.monsquito);
            expect(this.player1).toBeAbleToSelect(this.alaka);
            expect(this.player1).toBeAbleToSelect(this.flaxia);
            this.player1.clickCard(this.flaxia);
            expect(this.flaxia.damage).toBe(2);
            expect(this.player1).isReadyToTakeAction();
        });
    });

    it('logs the damage it deals after fighting', function () {
        this.setupTest({
            player1: { house: 'dis', inPlay: ['monsquito'] },
            player2: { inPlay: ['flaxia', 'dust-pixie'] }
        });
        this.player1.fightWith(this.monsquito, this.dustPixie);
        this.player1.clickCard(this.flaxia);
        expect(this.flaxia.damage).toBe(2);
        expect(this).toHaveRecentChatMessage('player1 uses Monsquito to deal 2 damage to Flaxia');
        expect(this.player1).isReadyToTakeAction();
    });
});
