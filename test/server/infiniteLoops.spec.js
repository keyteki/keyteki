describe('Infinite loops', function () {
    describe('Reassembling Automaton at 0 power', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'mars',
                    hand: ['plague-wind']
                },
                player2: {
                    inPlay: ['reassembling-automaton', 'troll']
                }
            });
            this.player1.play(this.plagueWind);
            for (let i = 0; i < 25; i++) {
                this.player1.clickPrompt(i % 2 ? 'Left' : 'Right');
            }
        });

        it('asks the active player how many more times to resolve the loop', function () {
            expect(this.player1).toHavePrompt(
                'Infinite loop: how many more times should it resolve?'
            );
            expect(this.player1).toHavePromptButton('Stop now');
            expect(this.player1).toHavePromptButton('100 more');
        });

        it('removes the looping card from play without destroying it when stopped', function () {
            this.player1.clickPrompt('Stop now');
            expect(this.reassemblingAutomaton.location).toBe('discard');
            expect(this.troll.location).toBe('play area');
            expect(this.getChatLogs(1)).toContain(
                "player1 stops resolving the loop and places Reassembling Automaton in its owner's discard pile"
            );
            expect(this.player1).isReadyToTakeAction();
        });

        it('resolves the loop the chosen number of extra times', function () {
            this.player1.clickPrompt('1 more');
            this.player1.clickPrompt('Left');
            expect(this.reassemblingAutomaton.location).toBe('discard');
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('cancelling the loop prompt in manual mode', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'mars',
                    hand: ['plague-wind']
                },
                player2: {
                    inPlay: ['reassembling-automaton', 'troll']
                }
            });
            this.game.manualMode = true;
            this.player1.play(this.plagueWind);
            for (let i = 0; i < 25; i++) {
                this.player1.clickPrompt(i % 2 ? 'Left' : 'Right');
            }
        });

        it('asks again on the next resolution', function () {
            this.player1.clickPrompt('Cancel Prompt');
            this.player1.clickPrompt('Left');
            expect(this.player1).toHavePrompt(
                'Infinite loop: how many more times should it resolve?'
            );
        });
    });

    describe("Closed-Door Negotiation with Po's Pixies and Ether Spider", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'ekwidon',
                    hand: ['closed-door-negotiation']
                },
                player2: {
                    amber: 3,
                    inPlay: ['po-s-pixies', 'ether-spider']
                }
            });
            this.player1.play(this.closedDoorNegotiation);
        });

        it('asks the active player how many more times to resolve the loop', function () {
            expect(this.player1).toHavePrompt(
                'Infinite loop: how many more times should it resolve?'
            );
        });

        it('resolves the chosen number of extra times, then removes Ether Spider', function () {
            this.player1.clickPrompt('10 more');
            expect(this.etherSpider.location).toBe('discard');
            expect(this.poSPixies.location).toBe('play area');
            expect(this.player1.amber).toBe(36);
            expect(this.player2.amber).toBe(3);
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
