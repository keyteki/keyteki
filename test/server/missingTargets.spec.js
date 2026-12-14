describe('abilities without a target', function () {
    describe('when another ability triggers on the same play', function () {
        for (const [name, id, house, inPlay = []] of [
            ['Outnegotiate', 'outnegotiate', 'ekwidon'],
            ['Cacophonous Riot', 'cacophonous-riot', 'brobnar'],
            ['Call of the Void', 'call-of-the-void', 'unfathomable'],
            ['Refit', 'refit', 'staralliance', ['dextre']]
        ]) {
            it(`should do nothing for ${name}`, function () {
                this.setupTest({
                    player1: {
                        house: 'logos',
                        hand: ['library-access', id],
                        inPlay: inPlay
                    }
                });
                const card = this.player1.hand.find((c) => c.id === id);
                this.player1.play(this.libraryAccess);
                this.player1.player.activeHouse = house;
                this.player1.play(card);
                this.player1.clickPrompt(name);
                expect(card.location).toBe('discard');
                expect(this.getChatLogs(10).some((m) => m.includes(`uses ${name} to`))).toBe(false);
                expect(this.player1.hand.length).toBe(1);
                expect(this.player1).isReadyToTakeAction();
            });
        }
    });

    describe('when the prompt is cancelled in manual mode', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    hand: ['infurnace', 'squawker'],
                    discard: ['banish']
                },
                player2: {
                    amber: 5,
                    inPlay: ['troll', 'krump'],
                    discard: ['fertility-chant']
                }
            });
            this.game.manualMode = true;
        });

        it('should do nothing when a card prompt is skipped with /cancel-prompt', function () {
            this.player1.player.activeHouse = 'mars';
            this.player1.play(this.squawker);
            expect(this.player1).toBeAbleToSelect(this.troll);
            expect(this.player1.executeCommand('/cancel-prompt')).toBe(true);
            expect(this.troll.stunned).toBe(false);
            expect(this.krump.stunned).toBe(false);
            expect(this.player1).isReadyToTakeAction();
        });

        it('should do nothing when the last of several prompts is skipped with /cancel-prompt', function () {
            this.player1.play(this.infurnace);
            this.player1.clickPrompt("Opponent's");
            expect(this.player1.executeCommand('/cancel-prompt')).toBe(true);
            expect(this.fertilityChant.location).toBe('discard');
            expect(this.player2.amber).toBe(5);
            expect(this.player1).isReadyToTakeAction();
        });

        for (const [method, cancel] of [
            ['Cancel Prompt', (player) => player.clickPrompt('Cancel Prompt')],
            ['/cancel-prompt', (player) => player.executeCommand('/cancel-prompt')]
        ]) {
            it(`should not ask for the remaining targets after ${method}`, function () {
                this.player1.play(this.infurnace);
                cancel(this.player1);
                expect(this.banish.location).toBe('discard');
                expect(this.fertilityChant.location).toBe('discard');
                expect(this.player2.amber).toBe(5);
                expect(this.player1).isReadyToTakeAction();
            });
        }
    });
});
