// Game states for the dev board (/dev/board). `npm run board:fixtures` plays each one with the scenario runner
// and saves what player test0 is sent to client/dev/boardFixtures.json. Not a spec: vitest doesn't run it.

describe('Board', function () {
    it('empty', function () {
        this.setupTest({
            player1: { house: 'brobnar', hand: ['troll', 'anger', 'punch'] },
            player2: { hand: ['dust-pixie', 'lamindra'] }
        });
    });

    it('mid', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                amber: 4,
                keys: { red: true },
                inPlay: ['troll', 'bumpsy', 'krump', 'the-warchest'],
                hand: [
                    'anger',
                    'punch',
                    'blood-of-titans',
                    'smith',
                    'lava-ball',
                    'ganger-chieftain',
                    'gauntlet-of-command'
                ],
                discard: ['lomir-flamefist', 'tremor'],
                archives: ['mighty-tiger']
            },
            player2: {
                amber: 2,
                chains: 2,
                inPlay: ['dust-pixie', 'lamindra', 'urchin', 'mighty-javelin'],
                hand: ['ancient-bear', 'nepenthe-seed', 'fogbank'],
                discard: ['regrowth']
            }
        });
        this.player1.playUpgrade(this.bloodOfTitans, this.troll);
        this.troll.tokens.damage = 2;
        this.lamindra.stun();
        this.player1.reap(this.bumpsy);
    });

    it('crowded', function () {
        this.setupTest({
            player1: {
                house: 'untamed',
                amber: 5,
                keys: { red: true, blue: true },
                inPlay: [
                    'dust-pixie',
                    'snufflegator',
                    'ancient-bear',
                    'mighty-tiger',
                    'witch-of-the-eye',
                    'lupo-the-scarred',
                    'halacor',
                    'inka-the-spider',
                    'ritual-of-balance',
                    'nepenthe-seed'
                ],
                hand: [
                    'nature-s-call',
                    'regrowth',
                    'fogbank',
                    'lifeweb',
                    'cooperative-hunting',
                    'full-moon',
                    'nerve-blast',
                    'lava-ball',
                    'troll'
                ],
                discard: ['punch', 'anger', 'smith', 'krump', 'bumpsy', 'tremor', 'lomir-flamefist']
            },
            player2: {
                amber: 3,
                keys: { yellow: true },
                inPlay: [
                    'troll',
                    'bumpsy',
                    'krump',
                    'ganger-chieftain',
                    'headhunter',
                    'grenade-snib',
                    'lomir-flamefist',
                    'the-warchest',
                    'gauntlet-of-command'
                ],
                hand: ['anger', 'punch', 'tremor', 'brammo', 'brothers-in-battle', 'lava-ball']
            }
        });
    });

    it('upgrades', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                amber: 1,
                inPlay: [
                    'troll',
                    'bumpsy',
                    'krump',
                    'ganger-chieftain',
                    'headhunter',
                    'grenade-snib',
                    'the-warchest'
                ],
                hand: [
                    'blood-of-titans',
                    'yo-mama-mastery',
                    'phoenix-heart',
                    'strength-within',
                    'anger',
                    'punch'
                ]
            },
            player2: {
                amber: 1,
                inPlay: [
                    'dust-pixie',
                    'snufflegator',
                    'mighty-tiger',
                    'ancient-bear',
                    'witch-of-the-eye',
                    'halacor',
                    'nepenthe-seed'
                ],
                hand: ['way-of-the-bear', 'way-of-the-wolf']
            }
        });
        this.player1.playUpgrade(this.bloodOfTitans, this.troll);
        this.player1.playUpgrade(this.yoMamaMastery, this.troll);
        this.player1.playUpgrade(this.phoenixHeart, this.mightyTiger);
        this.player1.endTurn();
        this.player2.clickPrompt('untamed');
        this.player2.playUpgrade(this.wayOfTheBear, this.mightyTiger);
        this.player2.playUpgrade(this.wayOfTheWolf, this.mightyTiger);
        this.player2.endTurn();
        this.player1.clickPrompt('brobnar');
        this.player1.playUpgrade(this.strengthWithin, this.krump);
        this.player1.reap(this.troll);
        this.player1.reap(this.krump);
    });

    it('deploying', function () {
        this.setupTest({
            player1: {
                house: 'staralliance',
                inPlay: [
                    'lieutenant-khrkhar',
                    'medic-ingram',
                    'sensor-chief-garcia',
                    'commander-chan'
                ],
                hand: ['nurse-soto', 'crash-muldoon', 'explo-rover']
            },
            player2: { inPlay: ['troll', 'krump'] }
        });
        this.game.drop(
            this.player1.player.name,
            this.nurseSoto.uuid,
            'hand',
            'play area',
            'deploy-right'
        );
        this.game.continue();
    });

    it('drop-zones', function () {
        this.setupTest({
            player1: {
                house: 'staralliance',
                inPlay: ['lieutenant-khrkhar', 'medic-ingram'],
                hand: ['crash-muldoon', 'explo-rover']
            },
            player2: { inPlay: ['troll', 'krump'] }
        });
    });

    it('drop-zones-empty', function () {
        this.setupTest({
            player1: {
                house: 'staralliance',
                hand: ['crash-muldoon', 'explo-rover']
            },
            player2: { inPlay: ['troll', 'krump'] }
        });
    });

    it('prompt', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                amber: 1,
                inPlay: ['troll', 'krump'],
                hand: ['punch', 'anger', 'lava-ball']
            },
            player2: {
                amber: 6,
                inPlay: ['dust-pixie', 'lamindra', 'urchin', 'ancient-bear']
            }
        });
        this.player1.play(this.punch);
    });

    it('piles', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                amber: 2,
                inPlay: ['troll'],
                hand: ['anger', 'punch'],
                discard: [
                    'krump',
                    'bumpsy',
                    'smith',
                    'tremor',
                    'lomir-flamefist',
                    'ganger-chieftain',
                    'headhunter',
                    'grenade-snib',
                    'brammo',
                    'lava-ball',
                    'brothers-in-battle',
                    'the-warchest'
                ],
                archives: ['mighty-tiger', 'ancient-bear', 'dust-pixie']
            },
            player2: {
                inPlay: ['urchin'],
                discard: ['regrowth', 'fogbank', 'lifeweb', 'nature-s-call', 'full-moon']
            }
        });
    });

    it('shared', function () {
        const prophecies = ['overreach', 'heads-i-win', 'trust-your-feelings', 'wasteful-regret'];
        this.setupTest({
            player1: {
                house: 'redemption',
                amber: 3,
                token: 'grumpus',
                prophecies,
                inPlay: ['ember-imp', 'troll'],
                hand: ['agamignus', 'doomsayer', 'ruthless-avenger']
            },
            player2: {
                amber: 4,
                token: 'prospector',
                prophecies,
                inPlay: ['krump', 'cephaloist']
            }
        });
        // The tide is only shown for a set that needs it
        this.player1.player.deckData.expansion = 496;
        this.player2.player.deckData.expansion = 496;
        this.player1.lowerTide();
        this.player1.activateProphecy(this.overreach, this.doomsayer);
    });

    it('house', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                inPlay: ['troll'],
                hand: ['anger', 'dust-pixie', 'punch']
            },
            player2: { inPlay: ['krump'], hand: ['dust-pixie'] }
        });
        this.player1.endTurn();
        this.player2.clickPrompt('brobnar');
        this.player2.endTurn();
    });

    it('lookup', function () {
        this.setupTest({
            player1: { house: 'dis', hand: ['etan-s-jar'] },
            player2: { inPlay: ['krump'] }
        });
        this.player1.play(this.etanSJar);
    });

    it('pick-house', function () {
        this.setupTest({
            player1: { house: 'brobnar', inPlay: ['troll'], hand: ['brothers-in-battle'] },
            player2: { inPlay: ['krump'] }
        });
        this.player1.play(this.brothersInBattle);
    });

    it('card-options', function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                inPlay: ['troll'],
                hand: ['anger', 'punch', 'krump', 'smith']
            },
            player2: { inPlay: ['krump'] }
        });
        this.player1.clickCard(this.anger);
    });
});
