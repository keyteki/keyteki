describe('readying cards', function () {
    describe('during the ready cards step', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'brobnar',
                    inPlay: ['the-chosen-one', 'troll', 'krump']
                },
                player2: {}
            });
            this.theChosenOne.exhaust();
            this.troll.exhaust();
            this.krump.exhaust();
        });

        it('readies every card without asking for an order when nothing reacts to readying', function () {
            this.player1.endTurn();
            expect(this.player1).not.toHavePrompt('Choose a card to ready');
            expect(this.theChosenOne.exhausted).toBe(false);
            expect(this.troll.exhausted).toBe(false);
            expect(this.krump.exhausted).toBe(false);
            this.player2.clickPrompt('untamed');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('with a card that reacts to readying', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'mars',
                    hand: ['nice-to-greet-you'],
                    inPlay: ['myx-the-tallminded', 'troll']
                },
                player2: {
                    inPlay: ['cosmicrux', 'mindwarper']
                }
            });
            this.myxTheTallminded.exhaust();
            this.mindwarper.exhaust();
        });

        it("asks for the order when an effect readies several cards and resolves each card's reactions before readying the next", function () {
            this.player1.play(this.niceToGreetYou);
            expect(this.player1).toHavePrompt('Choose a card to ready');
            expect(this.player1).toBeAbleToSelect(this.myxTheTallminded);
            expect(this.player1).toBeAbleToSelect(this.mindwarper);
            expect(this.player1).not.toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.cosmicrux);
            this.player1.clickCard(this.mindwarper);
            expect(this.mindwarper.exhausted).toBe(false);
            expect(this.mindwarper.damage).toBe(1);
            expect(this.myxTheTallminded.exhausted).toBe(false);
            expect(this.myxTheTallminded.damage).toBe(1);
            expect(this.troll.damage).toBe(0);
            expect(this.cosmicrux.damage).toBe(0);
            expect(this.player1).isReadyToTakeAction();
        });

        it('readies the cards in turn without asking when orderForcedAbilities is disabled', function () {
            this.player1.player.optionSettings.orderForcedAbilities = false;
            this.player1.play(this.niceToGreetYou);
            expect(this.mindwarper.exhausted).toBe(false);
            expect(this.mindwarper.damage).toBe(1);
            expect(this.myxTheTallminded.exhausted).toBe(false);
            expect(this.myxTheTallminded.damage).toBe(1);
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('with a card that exhausts itself after it readies', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'ouboros',
                    inPlay: ['seda-the-sleeper', 'troll']
                },
                player2: {}
            });
            this.sedaTheSleeper.exhaust();
            this.troll.exhaust();
        });

        it('does not ready it again', function () {
            this.player1.endTurn();
            expect(this.player1).toHavePrompt('Choose a card to ready');
            this.player1.clickCard(this.sedaTheSleeper);
            this.player1.clickCard(this.sedaTheSleeper);
            expect(this.sedaTheSleeper.damage).toBe(2);
            expect(this.sedaTheSleeper.exhausted).toBe(true);
            expect(this.troll.exhausted).toBe(false);
            this.player2.clickPrompt('untamed');
            expect(this.player2).isReadyToTakeAction();
        });
    });
});
