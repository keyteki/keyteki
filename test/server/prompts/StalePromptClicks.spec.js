describe('card clicks from a closed prompt', function () {
    beforeEach(function () {
        this.setupTest({
            player1: { house: 'brobnar', hand: ['troll'] },
            player2: { inPlay: ['lamindra'] }
        });

        this.promptId = () => this.player1Object.getState(this.player1Object).promptId;
        this.click = (card, promptId) => {
            this.game.cardClicked(this.player1Object.name, card.uuid, promptId);
            this.game.continue();
        };
    });

    it('sends the active player the id of their prompt, and none to the other', function () {
        expect(this.promptId()).toEqual(expect.any(String));
        expect(this.player2Object.getState(this.player1Object).promptId).toBeUndefined();
    });

    it('gives a new prompt a new id', function () {
        const main = this.promptId();
        this.player1.clickCard(this.troll);

        expect(this.player1).toHavePrompt('Troll');
        expect(this.promptId()).not.toBe(main);
    });

    it('accepts a click from the prompt that is open', function () {
        this.click(this.troll, this.promptId());

        expect(this.player1).toHavePrompt('Troll');
    });

    it('accepts a click that names no prompt', function () {
        this.click(this.troll);

        expect(this.player1).toHavePrompt('Troll');
    });

    it('ignores a click from a prompt that has closed', function () {
        this.click(this.troll, 'a-closed-prompt');

        expect(this.player1).not.toHavePrompt('Troll');
        expect(this.troll.location).toBe('hand');
    });

    it('ignores a drop from a prompt that has closed', function () {
        this.game.manualMode = true;
        this.game.drop(this.player1Object.name, this.troll.uuid, 'hand', 'discard', null, 'closed');

        expect(this.troll.location).toBe('hand');
    });
});

describe('selection the client may show before the server answers', function () {
    it('is sent for a plain choice of up to some cards', function () {
        this.setupTest({
            player1: { house: 'untamed', hand: ['nature-s-call'] },
            player2: { inPlay: ['troll', 'krump'] }
        });
        this.player1.play(this.natureSCall);

        expect(this.player1Object.getState(this.player1Object).selectToggle).toEqual({
            limit: 3
        });
    });

    it('is not sent for a choice that fires on the first card', function () {
        this.setupTest({
            player1: { house: 'brobnar', hand: ['punch'] },
            player2: { inPlay: ['lamindra'] }
        });
        this.player1.play(this.punch);

        expect(this.player1).toHavePrompt('Punch');
        expect(this.player1Object.getState(this.player1Object).selectToggle).toBeUndefined();
    });
});
