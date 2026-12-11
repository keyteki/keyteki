const Effects = require('../../../../server/game/effects.js');

describe('Tails, You Lose', function () {
    describe("Tails, You Lose's ability", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    prophecies: [
                        'tails-you-lose',
                        'expect-the-unexpected',
                        'forge-ahead-with-confidence',
                        'fate-laughs-at-your-plans'
                    ],
                    hand: ['ember-imp', 'parasitic-arachnoid'],
                    inPlay: ['charette']
                },
                player2: {
                    amber: 4,
                    hand: ['troll'],
                    inPlay: ['rowdy-skald', 'hard-simpson']
                }
            });
        });

        it('should fulfill when opponent plays a creature adjacent to a creature of a different house', function () {
            this.player1.activateProphecy(this.tailsYouLose, this.parasiticArachnoid);
            this.player1.endTurn();
            this.player1.clickPrompt('Done');
            this.player2.clickPrompt('brobnar');
            this.player2.playCreature(this.troll);
            this.player2.clickCard(this.troll);
            expect(this.player2.amber).toBe(2);
            expect(this.troll.amber).toBe(2);
            expect(this.parasiticArachnoid.location).toBe('discard');
            expect(this.player2).isReadyToTakeAction();
        });

        it('should not fulfill when opponent plays a creature adjacent to a creature of the same house', function () {
            this.player1.activateProphecy(this.tailsYouLose, this.parasiticArachnoid);
            this.player1.endTurn();
            this.player1.clickPrompt('Done');
            this.player2.clickPrompt('brobnar');
            this.player2.playCreature(this.troll, true);
            expect(this.parasiticArachnoid.location).toBe('under');
            expect(this.player2).isReadyToTakeAction();
        });

        it('should allow flipping at the end of your turn', function () {
            this.player1.activateProphecy(this.tailsYouLose, this.parasiticArachnoid);
            this.player1.endTurn();
            this.player1.clickCard(this.tailsYouLose);
            expect(this.tailsYouLose.activeProphecy).toBe(false);
            expect(this.expectTheUnexpected.activeProphecy).toBe(true);
            expect(this.parasiticArachnoid.location).toBe('under');
            expect(this.parasiticArachnoid.parent).toBe(this.expectTheUnexpected);
            this.player2.clickPrompt('brobnar');
        });
    });

    describe('when a Play: ability creates a neighbor', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    prophecies: [
                        'tails-you-lose',
                        'expect-the-unexpected',
                        'forge-ahead-with-confidence',
                        'fate-laughs-at-your-plans'
                    ],
                    hand: ['parasitic-arachnoid']
                },
                player2: {
                    token: 'warrior',
                    hand: ['legionary-trainer']
                }
            });
        });

        it('should not fulfill when the creature was not adjacent to a creature of a different house when played', function () {
            this.player1.activateProphecy(this.tailsYouLose, this.parasiticArachnoid);
            this.player1.endTurn();
            this.player1.clickPrompt('Done');
            this.player2.clickPrompt('saurian');
            this.player2.play(this.legionaryTrainer);
            this.player2.clickPrompt('Left');
            expect(this.legionaryTrainer.neighbors[0].name).toBe('Warrior');
            expect(this.parasiticArachnoid.location).toBe('under');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    it('should be fulfilled when the played creature is destroyed by another prophecy first', function () {
        this.setupTest({
            player1: {
                house: 'staralliance',
                prophecies: [
                    'look-how-far-you-ve-come',
                    'overreach',
                    'tails-you-lose',
                    'heads-i-win'
                ],
                hand: ['omicron-callen', 'ensign-clark']
            },
            player2: {
                inPlay: ['dextre', 'batdrone'],
                hand: ['dust-pixie']
            }
        });
        this.lookHowFarYouVeCome.activeProphecy = true;
        this.tailsYouLose.activeProphecy = true;
        const context = this.game.getFrameworkContext(this.player1.player);
        this.game.actions
            .placeUnder({ parent: this.lookHowFarYouVeCome, facedown: true })
            .resolve(this.omicronCallen, context);
        this.game.actions
            .placeUnder({ parent: this.tailsYouLose, facedown: true })
            .resolve(this.ensignClark, context);
        this.game.continue();
        this.player1.endTurn();
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('untamed');
        this.player2.playCreature(this.dustPixie);
        this.player2.clickCard(this.lookHowFarYouVeCome);
        expect(this.dustPixie.location).toBe('discard');
        expect(this.dextre.location).toBe('play area');
        expect(this.batdrone.location).toBe('play area');
        expect(this.lookHowFarYouVeCome.activeProphecy).toBe(false);
        expect(this.tailsYouLose.activeProphecy).toBe(false);
        expect(this.ensignClark.location).toBe('discard');
        expect(this.player2).isReadyToTakeAction();
    });

    describe('with house enhanced creatures', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    house: 'dis',
                    prophecies: [
                        'tails-you-lose',
                        'heads-i-win',
                        'forge-ahead-with-confidence',
                        'fate-laughs-at-your-plans'
                    ],
                    hand: ['parasitic-arachnoid']
                },
                player2: {
                    inPlay: ['dextre'],
                    hand: ['ember-imp', 'batdrone']
                }
            });
            this.playNextToDextre = (card, house) => {
                this.player1.activateProphecy(this.tailsYouLose, this.parasiticArachnoid);
                this.player1.endTurn();
                this.player1.clickPrompt('Done');
                this.player2.clickPrompt(house);
                this.player2.playCreature(card);
            };
        });

        it('should fulfill when only the neighbor has an extra house', function () {
            this.dextre.enhancements = ['dis'];
            this.playNextToDextre(this.emberImp, 'dis');
            expect(this.tailsYouLose.activeProphecy).toBe(false);
        });

        it('should fulfill when only the played creature has an extra house', function () {
            this.emberImp.enhancements = ['logos'];
            this.playNextToDextre(this.emberImp, 'dis');
            expect(this.tailsYouLose.activeProphecy).toBe(false);
        });

        it('should not fulfill when both creatures have exactly the same houses', function () {
            this.dextre.enhancements = ['dis'];
            this.batdrone.enhancements = ['dis'];
            this.playNextToDextre(this.batdrone, 'logos');
            expect(this.tailsYouLose.activeProphecy).toBe(true);
            expect(this.parasiticArachnoid.location).toBe('under');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    for (const { title, house, fulfilled } of [
        { title: 'matching its neighbor', house: 'logos', fulfilled: false },
        { title: 'differing from its neighbor', house: 'dis', fulfilled: true }
    ]) {
        it(`should use the changed house ${title} of a creature that has left play`, function () {
            this.setupTest({
                player1: {
                    house: 'staralliance',
                    prophecies: [
                        'look-how-far-you-ve-come',
                        'overreach',
                        'tails-you-lose',
                        'heads-i-win'
                    ],
                    hand: ['thunk', 'ensign-clark']
                },
                player2: {
                    inPlay: ['dextre'],
                    hand: ['batdrone']
                }
            });
            this.tailsYouLose.activeProphecy = true;
            this.lookHowFarYouVeCome.activeProphecy = true;
            const context = this.game.getFrameworkContext(this.player1.player);
            for (const [parent, card] of [
                [this.lookHowFarYouVeCome, this.thunk],
                [this.tailsYouLose, this.ensignClark]
            ]) {
                this.game.actions.placeUnder({ parent, facedown: true }).resolve(card, context);
            }
            this.game.actions
                .cardLastingEffect({
                    target: this.batdrone,
                    allowedLocations: 'any',
                    duration: 'lastingEffect',
                    effect: Effects.changeHouse(house)
                })
                .resolve(this.batdrone, context);
            this.game.continue();
            this.player1.endTurn();
            this.player1.clickPrompt('Done');
            this.player2.clickPrompt(house);
            this.player2.playCreature(this.batdrone);
            if (fulfilled) {
                this.player2.clickCard(this.lookHowFarYouVeCome);
            }
            expect(this.batdrone.location).toBe('discard');
            expect(this.tailsYouLose.activeProphecy).toBe(!fulfilled);
        });
    }
});
