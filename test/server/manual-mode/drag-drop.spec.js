describe('Drag and drop card', function () {
    describe('functionality', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: ['logos'],
                    hand: [
                        'titan-mechanic',
                        'hunting-witch',
                        'lamindra',
                        'duskrunner',
                        'tide-warp'
                    ],
                    inPlay: ['niffle-ape'],
                    discard: ['ancient-bear']
                },
                player2: {
                    inPlay: ['batdrone', 'archimedes'],
                    hand: ['dextre']
                }
            });

            this.game.manualMode = true;
        });

        describe('under a card in play', function () {
            beforeEach(function () {
                this.dropUnder = (card, parent, source = card.location) => {
                    this.game.drop('player1', card.uuid, source, 'under', parent.uuid);
                    this.game.continue();
                };
            });

            it('puts a card from hand there facedown', function () {
                this.dropUnder(this.lamindra, this.batdrone);
                expect(this.lamindra.location).toBe('under');
                expect(this.lamindra.facedown).toBe(true);
                expect(this.batdrone.childCards).toContain(this.lamindra);
            });

            it('puts a card from the discard there faceup', function () {
                this.dropUnder(this.ancientBear, this.niffleApe);
                expect(this.ancientBear.location).toBe('under');
                expect(this.ancientBear.facedown).toBe(false);
                expect(this.niffleApe.childCards).toContain(this.ancientBear);
            });

            it('does not put a card under itself, or under one not in play', function () {
                this.dropUnder(this.niffleApe, this.niffleApe);
                this.dropUnder(this.lamindra, this.dextre);
                expect(this.niffleApe.location).toBe('play area');
                expect(this.lamindra.location).toBe('hand');
            });

            it('does nothing outside manual mode', function () {
                this.game.manualMode = false;
                this.dropUnder(this.lamindra, this.batdrone);
                expect(this.lamindra.location).toBe('hand');
            });
        });

        it('player1 should be able to drag from play area to hand', function () {
            expect(this.niffleApe.location).toBe('play area');
            this.player1.drop(this.niffleApe, 'hand');
            expect(this.niffleApe.location).toBe('hand');
        });

        it('player2 should be able to drag from play area to hand', function () {
            expect(this.batdrone.location).toBe('play area');
            this.player2.drop(this.batdrone, 'hand');
            expect(this.batdrone.location).toBe('hand');
        });

        it('player1 should be able to drag a creature from hand to play area at left flank', function () {
            expect(this.titanMechanic.location).toBe('hand');
            this.player1.drop(this.titanMechanic, 'play area');
            expect(this.player1).toHavePromptButton('Left');
            expect(this.player1).toHavePromptButton('Right');
            this.player1.clickPrompt('Left');
            expect(this.titanMechanic.location).toBe('play area');
        });

        it('player1 should be able to drag a creature from hand to play area at right flank', function () {
            expect(this.titanMechanic.location).toBe('hand');
            this.player1.drop(this.titanMechanic, 'play area');
            expect(this.player1).toHavePromptButton('Left');
            expect(this.player1).toHavePromptButton('Right');
            this.player1.clickPrompt('Left');
            expect(this.titanMechanic.location).toBe('play area');
        });

        it("player2 should be able to drag a creature from hand to play area at a creature's right flank", function () {
            expect(this.dextre.location).toBe('hand');
            this.player2.drop(this.dextre, 'play area');
            expect(this.player2).toHavePromptButton('Left');
            expect(this.player2).toHavePromptButton('Right');
            expect(this.player2).toHavePromptButton('Deploy Left');
            expect(this.player2).toHavePromptButton('Deploy Right');
            this.player2.clickPrompt('Deploy Right');
            expect(this.player2).toBeAbleToSelect(this.batdrone);
            expect(this.player2).toBeAbleToSelect(this.archimedes);
            this.player2.clickCard(this.batdrone);
            expect(this.dextre.location).toBe('play area');
            expect(this.dextre.neighbors[0]).toBe(this.batdrone);
            expect(this.dextre.neighbors[1]).toBe(this.archimedes);
        });

        it("player2 should be able to drag a creature from hand to play area at a creature's left flank", function () {
            expect(this.dextre.location).toBe('hand');
            this.player2.drop(this.dextre, 'play area');
            expect(this.player2).toHavePromptButton('Left');
            expect(this.player2).toHavePromptButton('Right');
            expect(this.player2).toHavePromptButton('Deploy Left');
            expect(this.player2).toHavePromptButton('Deploy Right');
            this.player2.clickPrompt('Deploy Left');
            expect(this.player2).toBeAbleToSelect(this.batdrone);
            expect(this.player2).toBeAbleToSelect(this.archimedes);
            this.player2.clickCard(this.archimedes);
            expect(this.dextre.location).toBe('play area');
            expect(this.dextre.neighbors[0]).toBe(this.batdrone);
            expect(this.dextre.neighbors[1]).toBe(this.archimedes);
        });

        it('player1 should be able to drag an artifact from hand to play area', function () {
            expect(this.tideWarp.location).toBe('hand');
            this.player1.drop(this.tideWarp, 'play area');
            expect(this.tideWarp.location).toBe('play area');
        });

        it('player1 should be able to drag an artifact from hand to play area', function () {
            expect(this.tideWarp.location).toBe('hand');
            this.player1.drop(this.tideWarp, 'play area');
            expect(this.tideWarp.location).toBe('play area');
        });

        it('player1 should be able to drag an upgrade from hand to play area', function () {
            expect(this.duskrunner.location).toBe('hand');
            this.player1.drop(this.duskrunner, 'play area');
            expect(this.player1).toBeAbleToSelect(this.niffleApe);
            expect(this.player1).toBeAbleToSelect(this.batdrone);
            expect(this.player1).toBeAbleToSelect(this.archimedes);
            this.player1.clickCard(this.niffleApe);
            expect(this.duskrunner.location).toBe('play area');
            expect(this.duskrunner.parent).toBe(this.niffleApe);
        });
    });

    describe('creature-as-upgrade drag', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'staralliance',
                    hand: ['pupgrade'],
                    inPlay: ['helmsman-spears', 'pelf']
                },
                player2: {
                    inPlay: ['troll']
                }
            });
        });

        it('should prompt to choose between playing as creature or upgrade', function () {
            this.player1.drop(this.pupgrade, 'play area');
            expect(this.player1).toHavePromptButton('Play this creature');
            expect(this.player1).toHavePromptButton('Play this upgrade');
            expect(this.player1).toHavePromptButton('Cancel');
            this.player1.clickPrompt('Cancel');
            expect(this.pupgrade.location).toBe('hand');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should let the player play it as an upgrade after dragging', function () {
            this.player1.drop(this.pupgrade, 'play area');
            this.player1.clickPrompt('Play this upgrade');
            this.player1.clickCard(this.helmsmanSpears);
            expect(this.pupgrade.location).toBe('play area');
            expect(this.pupgrade.parent).toBe(this.helmsmanSpears);
            expect(this.player1).isReadyToTakeAction();
        });

        it('should let the player play it as a creature after dragging', function () {
            this.player1.drop(this.pupgrade, 'play area');
            this.player1.clickPrompt('Play this creature');
            this.player1.clickPrompt('Left');
            expect(this.pupgrade.location).toBe('play area');
            expect(this.pupgrade.type).toBe('creature');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should let the player cancel the drag', function () {
            this.player1.drop(this.pupgrade, 'play area');
            this.player1.clickPrompt('Cancel');
            expect(this.pupgrade.location).toBe('hand');
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('functionality', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: ['untamed'],
                    hand: ['tireless-crocag', 'lamindra'],
                    inPlay: ['niffle-ape'],
                    discard: ['ancient-bear']
                },
                player2: {
                    hand: ['dextre'],
                    inPlay: ['universal-keylock']
                }
            });

            this.game.manualMode = true;
        });

        it('should apply persistent effects', function () {
            this.player1.drop(this.lamindra, 'play area');
            this.player1.clickPrompt('Left');
            expect(this.lamindra.location).toBe('play area');
            expect(this.niffleApe.getKeywordValue('elusive')).toBe(1);
        });

        it('should unapply persistent effects', function () {
            expect(this.player1.player.getCurrentKeyCost()).toBe(9);
            expect(this.player2.player.getCurrentKeyCost()).toBe(9);
            this.player2.drop(this.universalKeylock, 'discard');
            expect(this.universalKeylock.location).toBe('discard');
            expect(this.player1.player.getCurrentKeyCost()).toBe(6);
            expect(this.player2.player.getCurrentKeyCost()).toBe(6);
        });

        it('should apply terminal condition', function () {
            this.player1.drop(this.tirelessCrocag, 'play area');
            this.player1.clickPrompt('Left');
            expect(this.tirelessCrocag.location).toBe('discard');
        });
    });
});
