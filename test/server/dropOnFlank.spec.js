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

    it('plays a creature with deploy on the flank it was dropped on', function () {
        this.drop(this.lionBautrem, 'right');
        expect(this.player1.player.creaturesInPlay[2]).toBe(this.lionBautrem);
        expect(this.player1).toHavePrompt('Choose a card to play, discard or use');
    });

    it('offers only the deploy choices when dropped between creatures', function () {
        this.drop(this.lionBautrem, 'deploy');
        expect(this.player1).toHavePromptButton('Deploy Left');
        expect(this.player1).toHavePromptButton('Deploy Right');
        expect(this.player1).not.toHavePromptButton('Left');
        expect(this.player1).not.toHavePromptButton('Right');
        this.player1.clickPrompt('Deploy Left');
        this.player1.clickCard(this.greyMonk);
        expect(this.player1.player.creaturesInPlay[1]).toBe(this.lionBautrem);
    });

    it('offers every choice when a creature without deploy is dropped between creatures', function () {
        this.drop(this.sequis, 'deploy');
        expect(this.player1).toHavePrompt('Which flank do you want to place this creature on?');
        expect(this.player1).toHavePromptButton('Left');
    });

    it('tells the client which creatures in hand can deploy', function () {
        expect(this.lionBautrem.getSummary(this.player1.player).canDeploy).toBe(true);
        expect(this.sequis.getSummary(this.player1.player).canDeploy).toBe(false);
        expect(this.lionBautrem.getSummary(this.player2.player).canDeploy).toBeUndefined();
    });

    it('offers only the deploy choices in manual mode when dropped between creatures', function () {
        this.game.manualMode = true;
        this.drop(this.sequis, 'deploy');
        expect(this.player1).toHavePromptButton('Deploy Right');
        expect(this.player1).not.toHavePromptButton('Left');
    });

    it('places it on that flank in manual mode', function () {
        this.game.manualMode = true;
        this.drop(this.sequis, 'left');
        expect(this.player1.player.creaturesInPlay[0]).toBe(this.sequis);
        expect(this.player1).not.toHavePrompt('Which flank do you want to place this creature on?');
    });
});
