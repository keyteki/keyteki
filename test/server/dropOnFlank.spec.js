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

    it('asks only for the creature to deploy beside when dropped on a deploy side', function () {
        this.drop(this.lionBautrem, 'deploy-left');
        expect(this.player1).toHavePrompt('Select a card to deploy to the left of');
        expect(this.player1).toHavePromptButton('Cancel');
        expect(this.player1).toBeAbleToSelect(this.bulwark);
        expect(this.player1).toBeAbleToSelect(this.greyMonk);
        expect(this.player1).not.toBeAbleToSelect(this.troll);
        this.player1.clickCard(this.greyMonk);
        expect(this.player1.player.creaturesInPlay[1]).toBe(this.lionBautrem);
        expect(this.player1).isReadyToTakeAction();
    });

    it('deploys to the right of the creature chosen when dropped on the right deploy side', function () {
        this.drop(this.lionBautrem, 'deploy-right');
        expect(this.player1).toHavePrompt('Select a card to deploy to the right of');
        this.player1.clickCard(this.bulwark);
        expect(this.player1.player.creaturesInPlay[1]).toBe(this.lionBautrem);
        expect(this.player1).isReadyToTakeAction();
    });

    it('shows the creature waiting to deploy, and which side it goes, until one is chosen', function () {
        this.drop(this.lionBautrem, 'deploy-right');
        const mine = this.lionBautrem.getSummary(this.player1.player);
        expect(mine.beingAttached).toBe(true);
        expect(mine.deploying).toBe('right');
        expect(this.lionBautrem.getSummary(this.player2.player).deploying).toBe('right');
        this.player1.clickCard(this.bulwark);
        expect(this.lionBautrem.getSummary(this.player1.player).beingAttached).toBe(false);
        expect(this.lionBautrem.getSummary(this.player1.player).deploying).toBeUndefined();
    });

    it('returns the creature to hand when the deploy is cancelled', function () {
        this.drop(this.lionBautrem, 'deploy-left');
        this.player1.clickPrompt('Cancel');
        expect(this.lionBautrem.location).toBe('hand');
        expect(this.lionBautrem.getSummary(this.player1.player).beingAttached).toBe(false);
        expect(this.player1).isReadyToTakeAction();
    });

    it('shows the creature waiting when deploy is chosen from the flank menu', function () {
        this.player1.clickCard(this.lionBautrem);
        this.player1.clickPrompt('Play this creature');
        this.player1.clickPrompt('Deploy Left');
        expect(this.lionBautrem.getSummary(this.player1.player).deploying).toBe('left');
        expect(this.player1).not.toHavePromptButton('Cancel');
        this.player1.clickCard(this.greyMonk);
        expect(this.player1.player.creaturesInPlay[1]).toBe(this.lionBautrem);
        expect(this.player1).isReadyToTakeAction();
    });

    it('offers every choice when a creature without deploy is dropped on a deploy side', function () {
        this.drop(this.sequis, 'deploy-left');
        expect(this.player1).toHavePrompt('Which flank do you want to place this creature on?');
        expect(this.player1).toHavePromptButton('Left');
    });

    it('asks only for the creature to deploy beside in manual mode when dropped on a deploy side', function () {
        this.game.manualMode = true;
        this.drop(this.sequis, 'deploy-right');
        expect(this.player1).toHavePrompt('Select a card to deploy to the right of');
        this.player1.clickCard(this.bulwark);
        expect(this.player1.player.creaturesInPlay[1]).toBe(this.sequis);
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

describe('Dropping a creature that can be played as an upgrade', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'staralliance',
                hand: ['explo-rover', 'medic-ingram'],
                inPlay: ['dust-pixie']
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

    it('tells the client which creatures in hand can be played as upgrades', function () {
        expect(this.exploRover.getSummary(this.player1.player).canPlayAsUpgrade).toBe(true);
        expect(this.medicIngram.getSummary(this.player1.player).canPlayAsUpgrade).toBe(false);
        expect(this.exploRover.getSummary(this.player2.player).canPlayAsUpgrade).toBeUndefined();
    });

    it('plays it as an upgrade when dropped on the upgrade zone', function () {
        this.drop(this.exploRover, 'upgrade');
        expect(this.player1).toHavePrompt('Choose a creature to attach this upgrade to');
        expect(this.player1).toBeAbleToSelect(this.dustPixie);
        expect(this.player1).toBeAbleToSelect(this.troll);
        this.player1.clickCard(this.troll);
        expect(this.exploRover.parent).toBe(this.troll);
        expect(this.player1).isReadyToTakeAction();
    });

    it('plays it as a creature on the flank it was dropped on, without asking how to play it', function () {
        this.drop(this.exploRover, 'left');
        expect(this.player1.player.creaturesInPlay[0]).toBe(this.exploRover);
        expect(this.player1).isReadyToTakeAction();
    });

    it('still asks how to play it when the drop names no zone', function () {
        this.drop(this.exploRover);
        expect(this.player1).toHavePrompt('How would you like to play this card?');
        expect(this.player1).toHavePromptButton('Play this upgrade');
        expect(this.player1).toHavePromptButton('Play this creature');
    });
});

describe('Dropping a creature that can be played as an upgrade on an empty battleline', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'staralliance',
                hand: ['explo-rover']
            },
            player2: {
                inPlay: ['troll']
            }
        });
    });

    it('offers the upgrade zone while any creature is in play', function () {
        expect(this.exploRover.getSummary(this.player1.player).canPlayAsUpgrade).toBe(true);
        this.player2.moveCard(this.troll, 'discard');
        expect(this.exploRover.getSummary(this.player1.player).canPlayAsUpgrade).toBe(false);
    });

    it('plays it on an opponent creature from the upgrade zone', function () {
        this.game.drop('player1', this.exploRover.uuid, 'hand', 'play area', 'upgrade');
        this.game.continue();
        expect(this.player1).toHavePrompt('Choose a creature to attach this upgrade to');
        this.player1.clickCard(this.troll);
        expect(this.exploRover.parent).toBe(this.troll);
    });

    it('plays it as a creature from the play zone', function () {
        this.game.drop('player1', this.exploRover.uuid, 'hand', 'play area', 'left');
        this.game.continue();
        expect(this.exploRover.location).toBe('play area');
        expect(this.player1).isReadyToTakeAction();
    });
});
