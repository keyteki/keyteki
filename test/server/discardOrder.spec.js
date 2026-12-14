describe('Discard order', function () {
    describe('when several cards are destroyed at once', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    hand: ['gateway-to-dis', 'flame-wreathed'],
                    inPlay: ['dust-pixie', 'ember-imp']
                },
                player2: {
                    inPlay: ['troll', 'krump', 'bumpsy']
                }
            });
            this.game.discardOrder.enabled = true;
        });

        it("asks the active player to order their own cards, then their opponent's", function () {
            this.player1.play(this.gatewayToDis);
            expect(this.player1).toHavePrompt(
                'Choose the order of your discard pile, starting with the top card'
            );
            expect(this.player1).toBeAbleToSelect(this.dustPixie);
            expect(this.player1).toBeAbleToSelect(this.emberImp);
            expect(this.player1).not.toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.gatewayToDis);
            this.player1.clickCard(this.dustPixie);
            this.player1.clickCard(this.emberImp);
            this.player1.clickPrompt('Done');

            expect(this.player1).toHavePrompt(
                "Choose the order of your opponent's discard pile, starting with the top card"
            );
            expect(this.player2).toHavePrompt('Waiting for opponent');
            expect(this.player1).toBeAbleToSelect(this.troll);
            expect(this.player1).not.toBeAbleToSelect(this.dustPixie);
            this.player1.clickCard(this.krump);
            this.player1.clickCard(this.bumpsy);
            this.player1.clickCard(this.troll);
            this.player1.clickPrompt('Done');

            expect(this.player1.player.discard).toEqual([
                this.gatewayToDis,
                this.dustPixie,
                this.emberImp
            ]);
            expect(this.player2.player.discard).toEqual([this.krump, this.bumpsy, this.troll]);
            expect(this.getChatLogs(2)).toEqual([
                'player1 chooses the order of their discard pile, from the top: Dust Pixie and Ember Imp',
                "player1 chooses the order of player2's discard pile, from the top: Krump, Bumpsy, and Troll"
            ]);
            expect(this.player1).isReadyToTakeAction();
        });

        it('numbers the cards in the order they are chosen', function () {
            this.player1.play(this.gatewayToDis);
            this.player1.clickCard(this.emberImp);
            expect(this.player1.player.getCardSelectionState(this.emberImp).order).toBe(1);
            expect(this.player1.player.getCardSelectionState(this.dustPixie).order).toBe(undefined);
            this.player1.clickCard(this.dustPixie);
            expect(this.player1.player.getCardSelectionState(this.dustPixie).order).toBe(2);
        });

        it('keeps the order the cards arrived in when Done is pressed with nothing chosen', function () {
            this.player1.play(this.gatewayToDis);
            const player1Order = this.player1.player.discard.slice(0, 2);
            this.player1.clickPrompt('Done');
            const player2Order = this.player2.player.discard.slice();
            this.player1.clickPrompt('Done');
            expect(this.player1.player.discard.slice(1)).toEqual(player1Order);
            expect(this.player2.player.discard).toEqual(player2Order);
            expect(this.player1).isReadyToTakeAction();
        });

        it('does not allow Done part way through choosing', function () {
            this.player1.play(this.gatewayToDis);
            this.player1.clickCard(this.emberImp);
            const done = this.player1
                .currentPrompt()
                .buttons.find((button) => button.text === 'Done');
            expect(done.disabled).toBe(true);
            this.player1.clickPrompt('Done');
            expect(this.player1).toHavePrompt(
                'Choose the order of your discard pile, starting with the top card'
            );
            this.player1.clickCard(this.dustPixie);
            this.player1.clickPrompt('Done');
            expect(this.player1.player.discard).toEqual([this.emberImp, this.dustPixie]);
            expect(this.player1).toHavePrompt(
                "Choose the order of your opponent's discard pile, starting with the top card"
            );
            expect(this.player2).toHavePrompt('Waiting for opponent');
        });

        it('orders an upgrade with the creature it was attached to', function () {
            this.player1.playUpgrade(this.flameWreathed, this.emberImp);
            this.player1.play(this.gatewayToDis);
            expect(this.player1).toBeAbleToSelect(this.flameWreathed);
            this.player1.clickCard(this.flameWreathed);
            this.player1.clickCard(this.emberImp);
            this.player1.clickCard(this.dustPixie);
            this.player1.clickPrompt('Done');
            this.player1.clickPrompt('Done');
            expect(this.player1.player.discard).toEqual([
                this.gatewayToDis,
                this.flameWreathed,
                this.emberImp,
                this.dustPixie
            ]);
        });

        it('does not ask when the setting used by tests is off', function () {
            this.game.discardOrder.enabled = false;
            this.player1.play(this.gatewayToDis);
            expect(this.player1).isReadyToTakeAction();
            expect(this.player2.player.discard.length).toBe(3);
        });
    });

    it('does not ask when only one card goes to a discard pile', function () {
        this.setupTest({
            player1: {
                house: 'dis',
                hand: ['gateway-to-dis'],
                inPlay: ['ember-imp']
            },
            player2: {
                inPlay: ['troll']
            }
        });
        this.game.discardOrder.enabled = true;
        this.player1.play(this.gatewayToDis);
        expect(this.emberImp.location).toBe('discard');
        expect(this.troll.location).toBe('discard');
        expect(this.player1).isReadyToTakeAction();
    });

    it('offers a card discarded twice in one batch only once', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                discard: ['troll', 'krump', 'bumpsy']
            },
            player2: {}
        });
        this.game.discardOrder.enabled = true;
        const discardOrder = this.game.discardOrder;
        const batch = discardOrder.startBatch();
        discardOrder.record(this.player1.player, [this.troll, this.krump]);
        discardOrder.record(this.player1.player, [this.bumpsy]);
        discardOrder.record(this.player1.player, [this.krump]);
        discardOrder.endBatch(batch);
        this.game.continue();

        this.player1.clickCard(this.krump);
        this.player1.clickCard(this.bumpsy);
        this.player1.clickCard(this.troll);
        this.player1.clickPrompt('Done');
        expect(this.player1.player.discard).toEqual([this.krump, this.bumpsy, this.troll]);
        expect(this.player1).isReadyToTakeAction();
    });

    it('keeps a card discarded later in the same place when the batch is ordered', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                discard: ['troll', 'krump', 'bumpsy']
            },
            player2: {}
        });
        this.game.discardOrder.enabled = true;
        const discard = this.player1.player.discard;
        discard.splice(0, discard.length, this.krump, this.troll, this.bumpsy);
        const discardOrder = this.game.discardOrder;
        const batch = discardOrder.startBatch();
        discardOrder.record(this.player1.player, [this.bumpsy]);
        discardOrder.record(this.player1.player, [this.krump]);
        discardOrder.endBatch(batch);
        this.game.continue();

        this.player1.clickCard(this.bumpsy);
        this.player1.clickCard(this.krump);
        this.player1.clickPrompt('Done');
        expect(this.player1.player.discard).toEqual([this.bumpsy, this.troll, this.krump]);
        expect(this.player1).isReadyToTakeAction();
    });

    it('does not ask for cards discarded from the top of a deck', function () {
        this.setupTest({
            player1: {
                house: 'unfathomable',
                hand: ['brine-reckoning']
            },
            player2: {}
        });
        this.game.discardOrder.enabled = true;
        this.player1.play(this.brineReckoning);
        expect(this.player1.player.discard.length).toBe(6);
        expect(this.player2.player.discard.length).toBe(5);
        expect(this.player1).isReadyToTakeAction();
    });
});
