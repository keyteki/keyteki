describe('Dragging a creature in play to use it', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'sanctum',
                inPlay: ['bulwark', 'grey-monk', 'lady-maxena']
            },
            player2: {
                inPlay: ['troll', 'champion-anaphiel', 'krump']
            }
        });

        this.drop = (card, target, at) => {
            this.game.drop('player1', card.uuid, 'play area', target, at);
            this.game.continue();
        };
    });

    it('reaps when dropped on reap', function () {
        this.drop(this.bulwark, 'reap');
        expect(this.player1.amber).toBe(1);
        expect(this.bulwark.exhausted).toBe(true);
        expect(this.player1).toHavePrompt('Choose a card to play, discard or use');
    });

    it('fights the creature it was dropped on without asking for a target', function () {
        this.player1.player.optionSettings.orderForcedAbilities = true;
        this.drop(this.bulwark, 'fight', this.championAnaphiel.uuid);
        expect(this.championAnaphiel.tokens.damage).toBe(3);
        expect(this.bulwark.exhausted).toBe(true);
        expect(this.player1).toHavePrompt('Choose a card to play, discard or use');
    });

    it('does nothing when dropped on a creature it cannot fight', function () {
        this.drop(this.bulwark, 'fight', this.troll.uuid);
        expect(this.bulwark.exhausted).toBe(false);
        expect(this.troll.tokens.damage).toBeUndefined();
        expect(this.player1).toHavePrompt('Choose a card to play, discard or use');
    });

    it('uses its action when dropped on action', function () {
        this.drop(this.ladyMaxena, 'action');
        expect(this.ladyMaxena.location).toBe('hand');
    });

    it('removes stun when a stunned creature is dropped on reap', function () {
        this.bulwark.stun();
        this.drop(this.bulwark, 'reap');
        expect(this.bulwark.stunned).toBe(false);
        expect(this.bulwark.exhausted).toBe(true);
        expect(this.player1.amber).toBe(0);
    });

    it('tells the client what each creature can be dragged to do', function () {
        const uses = this.greyMonk.getSummary(this.player1.player).uses;
        expect(uses.reap).toBe(true);
        expect(uses.action).toBe(false);
        expect(uses.fight).toEqual([this.championAnaphiel.uuid]);
        expect(this.ladyMaxena.getSummary(this.player1.player).uses.action).toBe(true);
        expect(this.greyMonk.getSummary(this.player2.player).uses).toBeUndefined();
        expect(this.troll.getSummary(this.player1.player).uses).toBeUndefined();
    });
});
