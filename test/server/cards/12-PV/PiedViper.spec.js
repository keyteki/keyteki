describe('Pied Viper', function () {
    describe("Pied Viper's ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    inPlay: ['pied-viper'],
                    hand: ['searine']
                },
                player2: {
                    inPlay: ['ancient-bear', 'ember-imp']
                }
            });
        });

        it('should gain control of a creature when it reaps and there are more enemy creatures', function () {
            this.player1.endTurn();
            this.player2.clickPrompt('untamed');
            this.player2.reap(this.ancientBear);
            this.player2.clickPrompt('Left');
            expect(this.ancientBear.controller).toBe(this.player1.player);
            expect(this.player2).isReadyToTakeAction();
            this.player2.endTurn();
            this.player1.clickPrompt('untamed');
            expect(this.ancientBear.controller).toBe(this.player1.player);
            this.player1.endTurn();
            this.player2.clickPrompt('untamed');
            expect(this.ancientBear.controller).toBe(this.player1.player);
            expect(this.player2).isReadyToTakeAction();
        });

        it('should not gain control when there are not more enemy creatures', function () {
            this.player1.play(this.searine);
            this.player1.endTurn();
            this.player2.clickPrompt('untamed');
            this.player2.reap(this.ancientBear);
            expect(this.ancientBear.controller).toBe(this.player2.player);
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('when it takes control during the after reap window', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    inPlay: ['pied-viper'],
                    amber: 3
                },
                player2: {
                    inPlay: ['cap-reigns', 'cændle-unit', 'troll']
                }
            });
            this.player1.endTurn();
            this.player2.clickPrompt('brobnar');
            this.handSize = this.player2.hand.length;
            this.player2.reap(this.troll);
            this.player2.clickCard(this.piedViper);
            this.player2.clickPrompt('Left');
        });

        it('gives the creature the after reap abilities of its new side, paid by its new controller', function () {
            expect(this.player2).toHavePromptButton('Cap Reigns');
            this.player2.clickPrompt('Cap Reigns');
            expect(this.troll.controller).toBe(this.player1.player);
            expect(this.player1.amber).toBe(2);
            expect(this.player2.amber).toBe(2);
            expect(this.player2).isReadyToTakeAction();
        });

        it('does not trigger abilities for which the creature was friendly when it reaped', function () {
            this.player2.clickPrompt('Autoresolve');
            expect(this.player2.hand.length).toBe(this.handSize);
            expect(this.player2).isReadyToTakeAction();
        });
    });
});
