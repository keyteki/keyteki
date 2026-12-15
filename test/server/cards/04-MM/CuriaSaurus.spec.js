describe('CuriaSaurus', function () {
    describe("CuriaSaurus's abilities", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'shadows',
                    hand: ['cyber-clone', 'mimic-gel'],
                    inPlay: ['curia-saurus', 'bad-penny']
                },
                player2: {
                    hand: [],
                    inPlay: ['troll', 'dextre'],
                    amber: 2
                }
            });
        });

        it('give every creature with amber on it a destroyed trigger', function () {
            this.badPenny.amber = 2;

            this.player1.fightWith(this.badPenny, this.troll);
            this.player1.clickCard(this.badPenny);
            this.player1.clickPrompt('Curia Saurus');

            expect(this.player1).toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.dextre);

            this.player1.clickCard(this.troll);

            expect(this.troll.amber).toBe(1);
        });
    });

    describe('with Annihilation Ritual', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'sanctum',
                    hand: ['the-spirit-s-way'],
                    inPlay: [
                        'curia-saurus',
                        'curia-saurus',
                        'annihilation-ritual',
                        'pitlord',
                        'shooler'
                    ]
                },
                player2: {
                    inPlay: ['bad-penny', 'mighty-tiger']
                }
            });
            this.pitlord.amber = 2;
            this.shooler.amber = 2;
            this.mightyTiger.amber = 2;
        });

        it('moves amber from each creature before Annihilation Ritual purges them', function () {
            this.player1.play(this.theSpiritSWay);
            this.player1.clickPrompt('Autoresolve');
            for (let i = 0; i < 4; i++) {
                expect(this.player1).toBeAbleToSelect(this.mightyTiger);
                expect(this.player1).not.toBeAbleToSelect(this.badPenny);
                this.player1.clickCard(this.mightyTiger);
            }
            for (let i = 0; i < 2; i++) {
                expect(this.player1).toBeAbleToSelect(this.pitlord);
                expect(this.player1).not.toBeAbleToSelect(this.shooler);
                this.player1.clickCard(this.pitlord);
            }

            expect(this.pitlord.location).toBe('purged');
            expect(this.shooler.location).toBe('purged');
            expect(this.mightyTiger.location).toBe('purged');
            expect(this.badPenny.location).toBe('play area');
            expect(this.badPenny.amber).toBe(0);
            expect(this.player1.amber).toBe(4);
            expect(this.player2.amber).toBe(2);
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
