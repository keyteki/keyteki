describe('Cosmicrux', function () {
    describe("Cosmicrux's abilities", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'brobnar',
                    inPlay: ['cosmicrux', 'troll']
                },
                player2: {
                    inPlay: ['charette']
                }
            });
        });

        it('deals 1 damage to a friendly creature when it readies', function () {
            this.troll.exhaust();
            this.player1.endTurn();
            expect(this.troll.damage).toBe(1);
            expect(this.cosmicrux.damage).toBe(0);
            expect(this.charette.damage).toBe(0);
            this.player2.clickPrompt('dis');
            expect(this.player2).isReadyToTakeAction();
        });

        it("deals 1 damage to an opponent's creature when it readies", function () {
            this.charette.exhaust();
            this.player1.endTurn();
            this.player2.clickPrompt('Dis');
            this.player2.endTurn();
            expect(this.troll.damage).toBe(0);
            expect(this.cosmicrux.damage).toBe(0);
            expect(this.charette.damage).toBe(1);
            this.player1.clickPrompt('brobnar');
            expect(this.player1).isReadyToTakeAction();
        });

        it('lets the player choose the ready order and damages each creature as it readies', function () {
            this.troll.exhaust();
            this.cosmicrux.exhaust();
            this.player1.endTurn();
            expect(this.player1).toHavePrompt('Choose a card to ready');
            expect(this.player1).toBeAbleToSelect(this.cosmicrux);
            expect(this.player1).toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.charette);
            this.player1.clickCard(this.troll);
            expect(this.troll.exhausted).toBe(false);
            expect(this.troll.damage).toBe(1);
            expect(this.cosmicrux.exhausted).toBe(false);
            expect(this.cosmicrux.damage).toBe(1);
            expect(this.charette.damage).toBe(0);
            this.player2.clickPrompt('dis');
            expect(this.player2).isReadyToTakeAction();
        });

        it('auto-resolves all triggers when orderForcedAbilities is disabled', function () {
            this.player1.player.optionSettings.orderForcedAbilities = false;
            this.troll.exhaust();
            this.cosmicrux.exhaust();
            this.player1.endTurn();
            expect(this.troll.damage).toBe(1);
            expect(this.cosmicrux.damage).toBe(1);
            expect(this.charette.damage).toBe(0);
            this.player2.clickPrompt('dis');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('Cosmicrux readies before its damage applies', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'brobnar',
                    inPlay: ['cosmicrux', 'troll', 'physaloha']
                },
                player2: {}
            });
        });

        it('readies an undamaged creature, then Cosmicrux deals damage to it', function () {
            this.troll.exhaust();
            this.player1.endTurn();
            expect(this.troll.exhausted).toBe(false);
            expect(this.troll.damage).toBe(1);
            this.player2.clickPrompt('untamed');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('Cosmicrux + The Chosen One', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'sanctum',
                    inPlay: ['the-chosen-one']
                },
                player2: {
                    house: 'brobnar',
                    inPlay: ['cosmicrux', 'troll']
                }
            });
        });

        it('does not deal damage when The Chosen One replaces the ready cards step', function () {
            this.troll.exhaust();
            this.cosmicrux.exhaust();
            this.player1.endTurn();
            this.player2.clickPrompt('brobnar');
            this.player2.endTurn();
            expect(this.troll.exhausted).toBe(true);
            expect(this.troll.damage).toBe(0);
            expect(this.cosmicrux.exhausted).toBe(true);
            expect(this.cosmicrux.damage).toBe(0);
            expect(this.theChosenOne.damage).toBe(2);
            this.player1.clickPrompt('sanctum');
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('Cosmicrux + Old Egad', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'brobnar',
                    inPlay: ['cosmicrux', 'urchin', 'old-egad', 'umbra']
                },
                player2: {}
            });
            this.oldEgad.armorUsed = this.oldEgad.armor;
            this.urchin.exhaust();
            this.oldEgad.exhaust();
            this.umbra.exhaust();
        });

        it('wards Umbra after its damage when Umbra readies before Old Egad', function () {
            this.player1.endTurn();
            this.player1.clickCard(this.urchin);
            expect(this.urchin.location).toBe('discard');
            expect(this.oldEgad.exhausted).toBe(true);
            expect(this.umbra.exhausted).toBe(true);
            this.player1.clickCard(this.umbra);
            expect(this.umbra.exhausted).toBe(false);
            expect(this.umbra.damage).toBe(1);
            expect(this.oldEgad.location).toBe('discard');
            expect(this.umbra.warded).toBe(true);
            expect(this.cosmicrux.damage).toBe(0);
            this.player2.clickPrompt('shadows');
            expect(this.player2).isReadyToTakeAction();
        });

        it('wards Umbra before its damage when Old Egad readies first', function () {
            this.player1.endTurn();
            this.player1.clickCard(this.urchin);
            this.player1.clickCard(this.oldEgad);
            expect(this.oldEgad.location).toBe('discard');
            expect(this.umbra.exhausted).toBe(false);
            expect(this.umbra.damage).toBe(0);
            expect(this.umbra.warded).toBe(false);
            expect(this.cosmicrux.damage).toBe(0);
            this.player2.clickPrompt('shadows');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('Cosmicrux + Clay More', function () {
        describe('with two Cosmicruxes', function () {
            beforeEach(function () {
                this.setupTest({
                    player1: {
                        house: 'shadows',
                        inPlay: ['troll', 'clay-more', 'umbra']
                    },
                    player2: {
                        inPlay: ['cosmicrux', 'cosmicrux']
                    }
                });
                this.damagedCosmicrux = this.player2.inPlay[0];
                this.damagedCosmicrux.damage = 4;
                this.undamagedCosmicrux = this.player2.inPlay[1];
            });

            it('only the surviving Cosmicrux damages creatures readied after Clay More destroys the other', function () {
                this.troll.exhaust();
                this.clayMore.exhaust();
                this.umbra.exhaust();
                this.player1.endTurn();

                this.player1.clickCard(this.clayMore);
                expect(this.player1).toHavePrompt('Any reactions?');
                this.player1.clickCard(this.undamagedCosmicrux);
                expect(this.clayMore.location).toBe('discard');
                expect(this.damagedCosmicrux.location).toBe('discard');
                expect(this.undamagedCosmicrux.damage).toBe(2);
                expect(this.troll.exhausted).toBe(true);
                expect(this.umbra.exhausted).toBe(true);

                this.player1.clickCard(this.troll);
                expect(this.troll.exhausted).toBe(false);
                expect(this.troll.damage).toBe(1);
                expect(this.umbra.exhausted).toBe(false);
                expect(this.umbra.damage).toBe(1);
                expect(this.undamagedCosmicrux.location).toBe('play area');
                expect(this.undamagedCosmicrux.damage).toBe(2);

                this.player2.clickPrompt('brobnar');
                expect(this.player2).isReadyToTakeAction();
            });
        });

        describe('with a single damaged Cosmicrux', function () {
            beforeEach(function () {
                this.setupTest({
                    player1: {
                        house: 'brobnar',
                        inPlay: ['clay-more', 'troll']
                    },
                    player2: {
                        inPlay: ['cosmicrux']
                    }
                });
                this.cosmicrux.damage = 4;
            });

            it('does not damage creatures readied after Cosmicrux is destroyed', function () {
                this.clayMore.exhaust();
                this.troll.exhaust();
                this.player1.endTurn();
                this.player1.clickCard(this.clayMore);
                expect(this.clayMore.location).toBe('discard');
                expect(this.cosmicrux.location).toBe('discard');
                expect(this.troll.exhausted).toBe(false);
                expect(this.troll.damage).toBe(0);
                expect(this.troll.location).toBe('play area');
                this.player2.clickPrompt('brobnar');
                expect(this.player2).isReadyToTakeAction();
            });
        });
    });

    describe('Cosmicrux + Giltspine Mesmerist', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'brobnar',
                    inPlay: ['troll', 'urchin']
                },
                player2: {
                    inPlay: ['cosmicrux', 'giltspine-mesmerist']
                }
            });
            this.troll.exhaust();
            this.urchin.exhaust();
            this.initialDiscard = this.player1.player.discard.length;
        });

        it('resolves both triggers for a creature before readying the next', function () {
            this.player1.endTurn();
            this.player1.clickCard(this.urchin);
            this.player1.clickCard(this.cosmicrux);
            expect(this.urchin.location).toBe('discard');
            expect(this.player1.player.discard.length).toBe(this.initialDiscard + 2);
            expect(this.troll.exhausted).toBe(false);
            expect(this.troll.damage).toBe(0);

            this.player1.clickCard(this.giltspineMesmerist);
            expect(this.troll.damage).toBe(1);
            expect(this.player1.player.discard.length).toBe(this.initialDiscard + 3);
            this.player2.clickPrompt('brobnar');
            expect(this.player2).isReadyToTakeAction();
        });

        it('can autoresolve the triggers for each creature', function () {
            this.player1.endTurn();
            this.player1.clickCard(this.troll);
            this.player1.clickPrompt('Autoresolve');
            expect(this.troll.damage).toBe(1);
            this.player1.clickPrompt('Autoresolve');
            expect(this.urchin.location).toBe('discard');
            expect(this.player1.player.discard.length).toBe(this.initialDiscard + 3);
            this.player2.clickPrompt('brobnar');
            expect(this.player2).isReadyToTakeAction();
        });

        it('auto-resolves the ready order and triggers when orderForcedAbilities is disabled', function () {
            this.player1.player.optionSettings.orderForcedAbilities = false;
            this.player1.endTurn();
            expect(this.troll.exhausted).toBe(false);
            expect(this.troll.damage).toBe(1);
            expect(this.urchin.location).toBe('discard');
            expect(this.player1.player.discard.length).toBe(this.initialDiscard + 3);
            this.player2.clickPrompt('brobnar');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('Cosmicrux + Giltspine Mesmerist + Poised Strike', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    inPlay: ['ember-imp', 'troll'],
                    hand: ['poised-strike']
                },
                player2: {
                    inPlay: ['cosmicrux', 'giltspine-mesmerist']
                }
            });
        });

        it('resolves every trigger for one creature before the next creature readies', function () {
            this.player1.playUpgrade(this.poisedStrike, this.emberImp);
            this.player1.reap(this.emberImp);
            this.troll.exhaust();
            const initialDiscard = this.player1.player.discard.length;
            this.player1.endTurn();

            this.player1.clickCard(this.troll);
            this.player1.clickCard(this.cosmicrux);
            expect(this.troll.damage).toBe(1);
            expect(this.player1.player.discard.length).toBe(initialDiscard + 1);
            expect(this.emberImp.exhausted).toBe(false);
            expect(this.emberImp.damage).toBe(0);

            this.player1.clickCard(this.cosmicrux);
            expect(this.emberImp.damage).toBe(1);
            expect(this.emberImp.location).toBe('play area');

            this.player1.clickCard(this.giltspineMesmerist);
            expect(this.emberImp.location).toBe('discard');
            expect(this.poisedStrike.location).toBe('discard');
            expect(this.player1.player.discard.length).toBe(initialDiscard + 4);

            this.player2.clickPrompt('brobnar');
            expect(this.player2).isReadyToTakeAction();
        });
    });
});
