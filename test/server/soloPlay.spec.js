describe('playing without an opponent', function () {
    beforeEach(function () {
        this.setupSolo = (player1) => {
            this.setupTest({ player1, player2: {} });
            delete this.game.playersAndSpectators.player2;
            this.player1.player.opponent = undefined;
        };
    });

    it('should not capture amber with each friendly creature', function () {
        this.setupSolo({
            house: 'saurian',
            hand: ['city-state-interest'],
            inPlay: ['questor-jarta', 'troll']
        });
        this.player1.play(this.cityStateInterest);
        expect(this.questorJarta.amber).toBe(0);
        expect(this.troll.amber).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    it('should not prompt to allocate captured amber', function () {
        this.setupSolo({
            house: 'geistoid',
            hand: ['hallowed-eve-festival'],
            inPlay: ['troll'],
            discard: ['echofly', 'echofly']
        });
        this.player1.moveCard(this.echofly, 'deck');
        this.player1.play(this.hallowedEveFestival);
        expect(this.echofly.location).toBe('discard');
        expect(this.troll.amber).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    for (const [id, house] of [
        ['cover-fire', 'shadows'],
        ['master-the-theory', 'logos'],
        ['untrum-s-serenity', 'untamed'],
        ['talent-scout', 'ekwidon']
    ]) {
        it(`should play ${id}`, function () {
            this.setupSolo({ house, amber: 1, hand: [id, 'troll'] });
            const card = this.player1.findCardByName(id);
            this.player1.play(card);
            expect(card.location).not.toBe('hand');
            expect(card.controller).toBe(this.player1.player);
            expect(this.player1.amber).toBeGreaterThanOrEqual(1);
        });
    }

    it('should discard a card to Luminous Boom and capture nothing', function () {
        this.setupSolo({
            house: 'sanctum',
            hand: ['luminous-boom', 'bulwark'],
            inPlay: ['troll']
        });
        this.player1.play(this.luminousBoom);
        this.player1.clickCard(this.bulwark);
        expect(this.bulwark.location).toBe('discard');
        expect(this.troll.amber).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    it('should deal the initial damage of Harmonic Pack', function () {
        this.setupSolo({ house: 'mars', hand: ['harmonic-pack'], inPlay: ['troll'] });
        this.player1.play(this.harmonicPack);
        this.player1.clickCard(this.troll);
        expect(this.troll.damage).toBe(2);
    });

    for (const [id, house] of [
        ['trickle-down-theory', 'shadows'],
        ['radix-of-suffering', 'dis'],
        ['shadowsaurus', 'shadows']
    ]) {
        it(`should use ${id}`, function () {
            this.setupSolo({ house, inPlay: [id, 'troll'] });
            const card = this.player1.findCardByName(id);
            this.player1.clickCard(card);
            this.player1.clickPrompt(
                id === 'trickle-down-theory'
                    ? "Use this card's Omni ability"
                    : "Use this card's Action ability"
            );
            expect(this.player1.amber).toBe(0);
            expect(this.player1).isReadyToTakeAction();
        });
    }

    for (const [id, house] of [
        ['spare-arm-carmine', 'shadows'],
        ['siphon-maw', 'unfathomable']
    ]) {
        it(`should reap with ${id}`, function () {
            this.setupSolo({ house, inPlay: [id] });
            this.player1.reap(this.player1.findCardByName(id));
            expect(this.player1.amber).toBe(1);
            expect(this.player1).isReadyToTakeAction();
        });
    }
});
