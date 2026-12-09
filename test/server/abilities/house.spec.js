describe('House changes', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                hand: ['troll', 'brain-stem-antenna', 'poltergeistoids']
            },
            player2: {
                hand: [
                    'orator-hissaro',
                    'censor-philo',
                    'exile',
                    'badge-of-unity',
                    'refit',
                    'collar-of-subordination'
                ],
                inPlay: ['diplomat-agung', 'lord-invidius', 'cpo-zytar']
            }
        });

        this.player1.makeMaverick(this.brainStemAntenna, 'brobnar');
        this.player1.makeMaverick(this.poltergeistoids, 'brobnar');
        this.player2.makeMaverick(this.badgeOfUnity, 'mars');
        this.player2.makeMaverick(this.diplomatAgung, 'mars');
        this.player2.makeMaverick(this.refit, 'mars');
        this.player2.makeMaverick(this.oratorHissaro, 'mars');
        this.censorPhilo.enhancements = ['mars'];
        this.player2.makeMaverick(this.censorPhilo, 'mars');
        this.player2.makeMaverick(this.exile, 'mars');
        this.player2.makeMaverick(this.collarOfSubordination, 'mars');
        this.player2.makeMaverick(this.lordInvidius, 'mars');

        this.player1.scrap(this.troll);
        this.player1.play(this.poltergeistoids);
        this.player1.clickCard(this.troll);
        this.player1.clickCard(this.troll);
        this.player1.playUpgrade(this.brainStemAntenna, this.troll);
    });

    it('belongs only to the house of the most recent change', function () {
        expect(this.troll.location).toBe('play area');
        expect(this.troll.getHouses()).toEqual(['geistoid']);

        this.player1.endTurn();
        this.player2.clickPrompt('mars');
        this.player2.reap(this.lordInvidius);
        this.player2.clickCard(this.troll);
        this.player2.clickPrompt('Right');
        expect(this.troll.getHouses()).toEqual(['dis']);
        expect(this.player2).isReadyToTakeAction();
    });

    describe('after Lord Invidius takes control', function () {
        beforeEach(function () {
            this.player1.endTurn();
            this.player2.clickPrompt('mars');
            this.player2.reap(this.lordInvidius);
            this.player2.clickCard(this.troll);
            this.player2.clickPrompt('Right');
        });

        it('returns to the earlier house when the newer change ends', function () {
            this.player2.play(this.exile);
            this.player2.clickCard(this.troll);
            expect(this.troll.controller).toBe(this.player1.player);
            expect(this.troll.getHouses()).toEqual(['geistoid']);

            this.player2.playUpgrade(this.collarOfSubordination, this.troll);
            this.player2.clickCard(this.troll);
            this.player2.clickPrompt('Right');
            expect(this.troll.controller).toBe(this.player2.player);
            expect(this.troll.getHouses()).toEqual(['dis']);
            expect(this.player2).isReadyToTakeAction();
        });

        it('drops houses added before a newer change', function () {
            this.player2.reap(this.diplomatAgung);
            this.player2.clickPrompt('sanctum');
            this.player2.clickCard(this.troll);
            expect(this.troll.getHouses()).toEqual(['dis', 'sanctum']);

            this.player2.play(this.oratorHissaro);
            this.player2.clickCard(this.troll);
            expect(this.troll.getHouses()).toEqual(['saurian']);

            this.player2.play(this.censorPhilo);
            expect(this.troll.getHouses()).toEqual(['mars']);
            expect(this.player2).isReadyToTakeAction();
        });

        it('keeps houses added after the newest change', function () {
            this.player2.play(this.censorPhilo);
            expect(this.troll.getHouses()).toEqual(['mars']);

            this.player2.playUpgrade(this.badgeOfUnity, this.troll);
            expect(this.troll.getHouses()).toEqual(['mars', 'staralliance']);

            this.player2.play(this.refit);
            this.player2.clickCard(this.poltergeistoids);
            this.player2.clickCard(this.lordInvidius);
            expect(this.troll.getHouses()).toEqual(['mars', 'staralliance']);

            this.player2.moveCard(this.refit, 'hand');
            this.player2.play(this.refit);
            this.player2.clickCard(this.poltergeistoids);
            this.player2.clickCard(this.troll);
            expect(this.troll.getHouses()).toEqual(['geistoid']);

            this.player2.moveCard(this.refit, 'hand');
            this.player2.play(this.refit);
            this.player2.clickCard(this.poltergeistoids);
            this.player2.clickCard(this.lordInvidius);
            expect(this.troll.getHouses()).toEqual(['mars', 'staralliance']);

            this.player2.endTurn();
            expect(this.troll.getHouses()).toEqual(['dis', 'staralliance']);
            this.player1.clickPrompt('brobnar');
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
