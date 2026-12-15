describe('Greedy Reprisal', function () {
    describe("Greedy Reprisal's ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    amber: 2,
                    house: 'sanctum',
                    prophecies: [
                        'overreach',
                        'heads-i-win',
                        'trust-your-feelings',
                        'wasteful-regret'
                    ],
                    hand: ['greedy-reprisal'],
                    inPlay: ['ember-imp', 'raiding-knight', 'almsmaster']
                },
                player2: {
                    amber: 3,
                    inPlay: ['krump', 'flaxia', 'searine']
                }
            });
        });

        it('should destroy a creature for each amber in opponent pool, one at a time', function () {
            this.player1.play(this.greedyReprisal);
            expect(this.player1).toHavePrompt('Choose a creature to destroy');
            expect(this.player1).toBeAbleToSelect(this.krump);
            expect(this.player1).toBeAbleToSelect(this.flaxia);
            expect(this.player1).toBeAbleToSelect(this.searine);
            expect(this.player1).toBeAbleToSelect(this.emberImp);
            expect(this.player1).toBeAbleToSelect(this.raidingKnight);
            expect(this.player1).toBeAbleToSelect(this.almsmaster);
            this.player1.clickCard(this.krump);
            expect(this.krump.location).toBe('discard');
            expect(this.player1).not.toBeAbleToSelect(this.krump);
            this.player1.clickCard(this.emberImp);
            expect(this.emberImp.location).toBe('discard');
            this.player1.clickCard(this.searine);
            expect(this.searine.location).toBe('discard');
            expect(this.flaxia.location).toBe('play area');
            expect(this.raidingKnight.location).toBe('play area');
            expect(this.almsmaster.location).toBe('play area');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should deal 2 damage to a friendly creature for each point of armor on enemy creatures', function () {
            this.player1.activateProphecy(this.overreach, this.greedyReprisal);
            this.player1.endTurn();
            this.player2.clickPrompt('brobnar');
            this.player2.reap(this.krump);
            expect(this.player2).toBeAbleToSelect(this.krump);
            expect(this.player2).toBeAbleToSelect(this.flaxia);
            expect(this.player2).toBeAbleToSelect(this.searine);
            expect(this.player2).not.toBeAbleToSelect(this.emberImp);
            expect(this.player2).not.toBeAbleToSelect(this.raidingKnight);
            expect(this.player2).not.toBeAbleToSelect(this.almsmaster);
            this.player2.clickCard(this.krump);
            this.player2.clickCard(this.flaxia);
            this.player2.clickCard(this.searine);
            expect(this.krump.damage).toBe(2);
            expect(this.flaxia.damage).toBe(2);
            expect(this.searine.damage).toBe(2);
            expect(this.greedyReprisal.location).toBe('discard');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe("Greedy Reprisal's ability with Neffru", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'sanctum',
                    hand: ['greedy-reprisal']
                },
                player2: {
                    amber: 2,
                    inPlay: ['krump', 'neffru', 'troll']
                }
            });
        });

        it('fixes the number of destructions before Neffru gives the opponent amber', function () {
            this.player1.play(this.greedyReprisal);
            this.player1.clickCard(this.krump);
            expect(this.krump.location).toBe('discard');
            expect(this.player2.amber).toBe(3);
            this.player1.clickCard(this.neffru);
            expect(this.neffru.location).toBe('discard');
            expect(this.troll.location).toBe('play area');
            expect(this.player2.amber).toBe(3);
            expect(this.player1).isReadyToTakeAction();
        });

        it('gives no amber for creatures destroyed after Neffru', function () {
            this.player1.play(this.greedyReprisal);
            this.player1.clickCard(this.neffru);
            this.player1.clickCard(this.krump);
            expect(this.neffru.location).toBe('discard');
            expect(this.krump.location).toBe('discard');
            expect(this.troll.location).toBe('play area');
            expect(this.player2.amber).toBe(2);
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('Greedy Reprisal played by a destroyed Jargogle', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'logos',
                    hand: ['jargogle', 'greedy-reprisal']
                },
                player2: {
                    amber: 2,
                    inPlay: ['shorty', 'troll', 'krump']
                }
            });
            this.player1.play(this.jargogle);
            this.player1.clickCard(this.greedyReprisal);
            this.jargogle.ready();
        });

        it('does not let a creature already being destroyed be chosen again', function () {
            this.player1.fightWith(this.jargogle, this.shorty);
            expect(this.player1).toHavePrompt('Choose a creature to destroy');
            this.player1.clickCard(this.troll);
            expect(this.player1).toHavePrompt('Choose a creature to destroy');
            expect(this.player1).not.toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.jargogle);
            this.player1.clickCard(this.krump);
            expect(this.troll.location).toBe('discard');
            expect(this.krump.location).toBe('discard');
            expect(this.shorty.location).toBe('play area');
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
