describe('Hamstrung', function () {
    describe("Hamstrung's ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    hand: ['hamstrung'],
                    discard: ['ancient-bear', 'infinity-strop']
                },
                player2: {
                    discard: ['hunting-witch', 'key-charge', 'niffle-kong', 'niffle-kong2']
                }
            });
        });

        it('should discard top card and purge it if it is a creature', function () {
            this.player1.moveCard(this.ancientBear, 'deck');
            this.player1.play(this.hamstrung);
            this.player1.clickPrompt('Mine');
            expect(this.ancientBear.location).toBe('purged');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should discard top card and not purge it if it is not a creature', function () {
            this.player1.moveCard(this.infinityStrop, 'deck');
            this.player1.play(this.hamstrung);
            this.player1.clickPrompt('Mine');
            expect(this.infinityStrop.location).toBe('discard');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should work on opponent deck for a creature', function () {
            this.player2.moveCard(this.huntingWitch, 'deck');
            this.player1.play(this.hamstrung);
            this.player1.clickPrompt("Opponent's");
            expect(this.huntingWitch.location).toBe('purged');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should not work on opponent deck for a non-creature', function () {
            this.player2.moveCard(this.keyCharge, 'deck');
            this.player1.play(this.hamstrung);
            this.player1.clickPrompt("Opponent's");
            expect(this.keyCharge.location).toBe('discard');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should do nothing if the deck is empty', function () {
            const p1DeckLen = this.player1.deck.length;
            this.player2.player.deck = [];
            this.player1.play(this.hamstrung);
            this.player1.clickPrompt("Opponent's");
            expect(this.player1.deck.length).toBe(p1DeckLen);
            expect(this.huntingWitch.location).toBe('discard');
            expect(this.player1).isReadyToTakeAction();
        });

        it('should not be able to target other half of gigantic', function () {
            this.player2.moveCard(this.niffleKong, 'deck');
            this.player2.moveCard(this.niffleKong2, 'discard');
            this.player1.play(this.hamstrung);
            this.player1.clickPrompt("Opponent's");
            expect(this.niffleKong.location).toBe('purged');
            expect(this.niffleKong2.location).toBe('discard');
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
