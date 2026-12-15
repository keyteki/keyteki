describe('Amberlution', function () {
    describe("Amberlution's ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'untamed',
                    hand: ['æmberlution', 'senator-shrix', 'bigtwig', 'city-gates'],
                    inPlay: ['troll']
                },
                player2: {
                    hand: ['umbra', 'bulleteye', 'fogbank'],
                    inPlay: ['krump']
                }
            });
        });

        it('destroys each creature and lets the active player choose a creature from either hand', function () {
            this.player1.play(this.æmberlution);
            expect(this.troll.location).toBe('discard');
            expect(this.krump.location).toBe('discard');
            expect(this.player1).toHavePrompt('Choose a creature to put into play');
            expect(this.player1).toBeAbleToSelect(this.senatorShrix);
            expect(this.player1).toBeAbleToSelect(this.bigtwig);
            expect(this.player1).toBeAbleToSelect(this.umbra);
            expect(this.player1).toBeAbleToSelect(this.bulleteye);
            expect(this.player1).not.toBeAbleToSelect(this.cityGates);
            expect(this.player1).not.toBeAbleToSelect(this.fogbank);
            expect(this.player1).not.toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.krump);
        });

        it("puts all of the active player's creatures into play before the opponent's when one of theirs is chosen first", function () {
            this.player1.play(this.æmberlution);
            this.player1.clickCard(this.senatorShrix);
            expect(this.senatorShrix.location).toBe('play area');
            expect(this.player1).toHavePrompt('Which flank do you want to place this creature on?');
            this.player1.clickPrompt('right');
            expect(this.bigtwig.location).toBe('play area');
            expect(this.umbra.location).toBe('hand');
            expect(this.bulleteye.location).toBe('hand');

            expect(this.player1).toHavePrompt('Choose a creature to put into play');
            expect(this.player1).toBeAbleToSelect(this.umbra);
            expect(this.player1).toBeAbleToSelect(this.bulleteye);
            this.player1.clickCard(this.bulleteye);
            this.player1.clickPrompt('left');
            expect(this.bulleteye.location).toBe('play area');
            expect(this.umbra.location).toBe('play area');
            expect(this.player1.player.creaturesInPlay).toEqual([this.senatorShrix, this.bigtwig]);
            expect(this.player2.player.creaturesInPlay).toEqual([this.umbra, this.bulleteye]);
            expect(this.senatorShrix.exhausted).toBe(false);
            expect(this.bigtwig.exhausted).toBe(false);
            expect(this.umbra.exhausted).toBe(false);
            expect(this.bulleteye.exhausted).toBe(false);
            expect(this.cityGates.location).toBe('hand');
            expect(this.fogbank.location).toBe('hand');

            this.player2.clickPrompt('untamed');
            expect(this.player2).isReadyToTakeAction();
        });

        it("puts all of the opponent's creatures into play first when one of theirs is chosen first", function () {
            this.player1.play(this.æmberlution);
            this.player1.clickCard(this.umbra);
            expect(this.umbra.location).toBe('play area');
            expect(this.player1).toHavePrompt('Which flank do you want to place this creature on?');
            this.player1.clickPrompt('right');
            expect(this.bulleteye.location).toBe('play area');
            expect(this.senatorShrix.location).toBe('hand');
            expect(this.bigtwig.location).toBe('hand');

            expect(this.player1).toHavePrompt('Choose a creature to put into play');
            expect(this.player1).toBeAbleToSelect(this.senatorShrix);
            expect(this.player1).toBeAbleToSelect(this.bigtwig);
            this.player1.clickCard(this.bigtwig);
            this.player1.clickPrompt('right');
            expect(this.player1.player.creaturesInPlay).toEqual([this.bigtwig, this.senatorShrix]);
            expect(this.player2.player.creaturesInPlay).toEqual([this.umbra, this.bulleteye]);

            this.player2.clickPrompt('untamed');
            expect(this.player2).isReadyToTakeAction();
        });

        it('ends the turn because of omega', function () {
            this.player1.play(this.æmberlution);
            this.player1.clickCard(this.senatorShrix);
            this.player1.clickPrompt('right');
            this.player1.clickCard(this.umbra);
            this.player1.clickPrompt('right');
            expect(this.player2).toHavePrompt('Choose which house you want to activate this turn');
            this.player2.clickPrompt('untamed');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe("Amberlution's and gigantic ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'logos',
                    amber: 1,
                    hand: ['ultra-gravitron', 'ultra-gravitron2', 'dextre']
                },
                player2: {
                    hand: [
                        'deusillus',
                        'deusillus',
                        'deusillus2',
                        'æmberlution',
                        'niffle-kong',
                        'senator-shrix',
                        'gebuk'
                    ],
                    inPlay: []
                }
            });

            this.deusillusBottom1 = this.player2.hand[0];
            this.deusillusBottom2 = this.player2.hand[1];

            this.player1.play(this.ultraGravitron2);
            expect(this.ultraGravitron2.location).toBe('play area');
            this.player1.endTurn();
            this.player2.clickPrompt('untamed');
        });

        it('puts only one gigantic creature into play, with each player’s creatures together', function () {
            this.player2.play(this.æmberlution);
            expect(this.ultraGravitron.location).toBe('discard');
            expect(this.ultraGravitron2.location).toBe('discard');

            expect(this.player2).toHavePrompt('Choose a creature to put into play');
            expect(this.player2).toBeAbleToSelect(this.deusillusBottom1);
            expect(this.player2).toBeAbleToSelect(this.deusillusBottom2);
            expect(this.player2).toBeAbleToSelect(this.deusillus2);
            expect(this.player2).toBeAbleToSelect(this.senatorShrix);
            expect(this.player2).toBeAbleToSelect(this.gebuk);
            expect(this.player2).toBeAbleToSelect(this.dextre);
            expect(this.player2).not.toBeAbleToSelect(this.ultraGravitron);
            expect(this.player2).not.toBeAbleToSelect(this.ultraGravitron2);
            expect(this.player2).not.toBeAbleToSelect(this.niffleKong);

            this.player2.clickCard(this.senatorShrix);
            expect(this.senatorShrix.location).toBe('play area');

            expect(this.player2).toHavePrompt('Choose a creature to put into play');
            expect(this.player2).toBeAbleToSelect(this.gebuk);
            expect(this.player2).toBeAbleToSelect(this.deusillusBottom2);
            expect(this.player2).not.toBeAbleToSelect(this.dextre);
            this.player2.clickCard(this.gebuk);
            this.player2.clickPrompt('left');
            expect(this.gebuk.location).toBe('play area');
            expect(this.dextre.location).toBe('hand');

            expect(this.player2).toHavePrompt('Choose a creature to put into play');
            expect(this.player2).not.toBeAbleToSelect(this.dextre);
            this.player2.clickCard(this.deusillusBottom2);
            this.player2.clickPrompt('left');
            expect(this.deusillusBottom2.location).toBe('play area');
            expect(this.deusillusBottom2.composedPart).toBe(this.deusillus2);

            expect(this.dextre.location).toBe('play area');
            expect(this.niffleKong.location).toBe('hand');
            this.player1.clickPrompt('logos');
            this.player1.clickPrompt('No');
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
