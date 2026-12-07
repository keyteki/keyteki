describe('Dropping a creature on a flank', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'sanctum',
                hand: ['sequis', 'lion-bautrem'],
                inPlay: ['bulwark', 'grey-monk']
            },
            player2: {
                inPlay: ['troll']
            }
        });

        this.drop = (card, flank) => {
            this.game.drop('player1', card.uuid, 'hand', 'play area', flank);
            this.game.continue();
        };
    });

    it('plays it on the left flank without asking', function () {
        this.drop(this.sequis, 'left');
        expect(this.player1.player.creaturesInPlay[0]).toBe(this.sequis);
        expect(this.player1).toHavePrompt('Choose a card to play, discard or use');
    });

    it('plays it on the right flank without asking', function () {
        this.drop(this.sequis, 'right');
        expect(this.player1.player.creaturesInPlay[2]).toBe(this.sequis);
        expect(this.player1).toHavePrompt('Choose a card to play, discard or use');
    });

    it('still asks when the drop names no flank', function () {
        this.drop(this.sequis);
        expect(this.player1).toHavePrompt('Which flank do you want to place this creature on?');
    });

    it('still asks a creature with deploy, so it can be deployed', function () {
        this.drop(this.lionBautrem, 'left');
        expect(this.player1).toHavePromptButton('Deploy Left');
    });

    it('places it on that flank in manual mode', function () {
        this.game.manualMode = true;
        this.drop(this.sequis, 'left');
        expect(this.player1.player.creaturesInPlay[0]).toBe(this.sequis);
        expect(this.player1).not.toHavePrompt('Which flank do you want to place this creature on?');
    });
});
