const minutes = (count) => count * 60 * 1000;

describe('claiming the win from an abandoned game', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'brobnar',
                hand: ['troll']
            },
            player2: {
                inPlay: ['batdrone']
            }
        });

        this.awayFor = (player, ms) => {
            player.socket = undefined;
            player.disconnectedAt = new Date(Date.now() - ms);
        };
        this.log = () => this.game.getPlainTextLog();
    });

    it('lets the waiting player claim once the game has waited 5 minutes on a disconnected player', function () {
        this.awayFor(this.player1.player, minutes(6));
        this.player1.player.awaitedSince = Date.now() - minutes(6);

        expect(this.game.checkAbandonment()).toBe(true);
        expect(this.game.abandonedBy).toBe('player1');
        expect(this.log()).toContain(
            'player1 has kept the game waiting too long. player2 may claim the win, or leave without a result.'
        );

        this.game.claimWin('player2');

        expect(this.game.winner).toBe(this.player2.player);
        expect(this.game.winReason).toBe('abandoned');
        expect(this.log()).toContain('player2 claims the win as player1 has abandoned the game');
    });

    it('does not offer a claim before 5 minutes', function () {
        this.awayFor(this.player1.player, minutes(4));

        expect(this.game.checkAbandonment()).toBe(false);
        expect(this.game.abandonedBy).toBeUndefined();
    });

    it('counts only the time the game has waited on the player', function () {
        this.player1.endTurn();
        this.awayFor(this.player1.player, minutes(20));
        this.player2.player.awaitedSince = Date.now() - minutes(20);

        expect(this.player1.player.awaitedSince).toBeUndefined();
        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('starts counting when the game turns to the player', function () {
        this.awayFor(this.player2.player, minutes(20));
        this.player1.endTurn();

        expect(this.player2.player.awaitedSince).toBeGreaterThan(Date.now() - 1000);
        expect(this.game.findAbandonment()).toBeUndefined();

        this.player2.player.awaitedSince -= minutes(5);
        expect(this.game.findAbandonment()).toBe(this.player2.player);
    });

    it('offers nothing while both players are disconnected', function () {
        this.awayFor(this.player1.player, minutes(10));
        this.awayFor(this.player2.player, minutes(10));
        this.player1.player.awaitedSince = Date.now() - minutes(10);

        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('does not count the time of an outage', function () {
        this.awayFor(this.player1.player, minutes(10));
        this.player1.player.awaitedSince = Date.now() - minutes(10);
        this.game.router.lastOutageAt = Date.now() - minutes(2);

        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('offers nothing in a tournament game', function () {
        this.awayFor(this.player1.player, minutes(10));
        this.player1.player.awaitedSince = Date.now() - minutes(10);
        this.game.challonge = { matchId: 1 };

        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('withdraws the claim when the player comes back', function () {
        this.awayFor(this.player1.player, minutes(6));
        this.player1.player.awaitedSince = Date.now() - minutes(6);
        this.game.checkAbandonment();

        this.game.reconnect({ id: 'socket' }, 'player1');
        this.game.claimWin('player2');

        expect(this.game.abandonedBy).toBeUndefined();
        expect(this.game.winner).toBeFalsy();
    });

    it('lets a player claim after their idle opponent is force-passed twice', function () {
        this.player1.player.forcePassCount = 2;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;

        expect(this.game.checkAbandonment()).toBe(true);
        expect(this.game.abandonedBy).toBe('player1');
    });

    it('does not let a player claim while the game is waiting on the claimant', function () {
        this.player1.player.forcePassCount = 2;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;
        this.player1.player.awaitedSince = undefined;
        this.player2.player.awaitedSince = Date.now() - minutes(10);

        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('stops offering the claim once the idle player is force-passed', function () {
        this.player1.player.forcePassCount = 2;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;
        this.game.checkAbandonment();
        expect(this.game.getState('player2').abandonedBy).toBe('player1');

        this.game.forcePassAvailable = false;

        expect(this.game.getState('player2').abandonedBy).toBeUndefined();
    });

    it('keeps a claim earned by idling when the idle player disconnects', function () {
        this.player1.player.forcePassCount = 2;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;
        this.game.checkAbandonment();

        this.awayFor(this.player1.player, 1000);

        expect(this.game.findAbandonment()).toBe(this.player1.player);
        expect(this.game.checkAbandonment()).toBe(false);
        this.game.claimWin('player2');
        expect(this.game.winReason).toBe('abandoned');
    });

    it('keeps a claim earned by idling when the idle player reconnects', function () {
        this.player1.player.forcePassCount = 2;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;
        this.awayFor(this.player1.player, 1000);
        this.game.checkAbandonment();

        this.game.reconnect({ id: 'socket' }, 'player1');

        expect(this.game.abandonedBy).toBe('player1');
        expect(this.game.getState('player2').abandonedBy).toBe('player1');
    });

    it('does not let a player claim after a single force-pass', function () {
        this.player1.player.forcePassCount = 1;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;

        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('withdraws the claim when the idle player acts', function () {
        this.player1.player.forcePassCount = 2;
        this.game.forcePassAvailable = true;
        this.player1.player.inactive = true;
        this.game.checkAbandonment();

        this.game.notePlayerEvent('player1');

        expect(this.game.abandonedBy).toBeUndefined();
        expect(this.game.findAbandonment()).toBeUndefined();
    });

    it('does not let the absent player claim', function () {
        this.awayFor(this.player1.player, minutes(6));
        this.player1.player.awaitedSince = Date.now() - minutes(6);
        this.game.checkAbandonment();

        this.game.claimWin('player1');

        expect(this.game.winner).toBeFalsy();
    });

    it('does not take a claim the table has not been offered', function () {
        this.awayFor(this.player1.player, minutes(6));
        this.player1.player.awaitedSince = Date.now() - minutes(6);

        this.game.claimWin('player2');

        expect(this.game.winner).toBeFalsy();
    });

    it('announces an abandonment only once until the player is back', function () {
        this.awayFor(this.player1.player, minutes(6));
        this.player1.player.awaitedSince = Date.now() - minutes(6);
        this.game.checkAbandonment();
        this.game.abandonedBy = undefined;
        this.game.checkAbandonment();

        const announcements = this.log().split('has kept the game waiting too long').length - 1;
        expect(announcements).toBe(1);
    });

    describe('a run of force-passed turns', function () {
        it('is kept when a force-pass is refused, as only the player can end it', function () {
            this.player1.player.forcePassCount = 2;
            this.player1.player.inactive = true;
            this.game.forcePassAvailable = true;
            this.player1.player.awaitedSince = undefined;

            this.game.forcePass('player2');

            expect(this.player1.player.forcePassCount).toBe(2);
            expect(this.game.forcePassAvailable).toBe(false);
        });

        it('offers force-pass again as soon as the idle player is asked to act', function () {
            this.player1.player.awaitedSince = Date.now() - minutes(6);
            this.player1.player.lastEventAt = Date.now() - minutes(6);
            this.game.checkInactivity();
            this.game.forcePass('player2');
            this.game.continue();
            expect(this.game.activePlayer).toBe(this.player2.player);
            expect(this.game.forcePassAvailable).toBe(false);

            this.player2.clickPrompt('untamed');
            this.player2.endTurn();

            expect(this.game.activePlayer).toBe(this.player1.player);
            expect(this.game.forcePassAvailable).toBe(true);
        });

        it('ends with any move by the player, flagged or not', function () {
            this.player1.player.forcePassCount = 2;
            this.player1.player.inactive = false;

            this.game.notePlayerEvent('player1');

            expect(this.player1.player.forcePassCount).toBe(0);
        });

        it("is not ended by the opponent's moves", function () {
            this.player1.player.forcePassCount = 2;

            this.game.notePlayerEvent('player2');

            expect(this.player1.player.forcePassCount).toBe(2);
        });

        it('is counted against the idle player when they are force-passed', function () {
            this.player1.player.awaitedSince = Date.now() - minutes(6);
            this.player1.player.lastEventAt = Date.now() - minutes(6);
            this.game.checkInactivity();

            this.game.forcePass('player2');

            expect(this.player1.player.forcePassCount).toBe(1);
            expect(this.player2.player.forcePassCount).toBe(0);
        });
    });

    describe('a move', function () {
        const send = (game, playerName, command) => {
            const before = game.moveMarker(playerName);
            command();
            game.continue();
            game.noteMoveSince(playerName, before);
        };

        beforeEach(function () {
            this.player1.player.forcePassCount = 2;
        });

        it('is not made by a refused force-pass or claim from the idle player', function () {
            send(this.game, 'player1', () => this.game.forcePass('player1'));
            send(this.game, 'player1', () => this.game.claimWin('player1'));

            expect(this.player1.player.forcePassCount).toBe(2);
        });

        it('is not made by clicking a card that does nothing', function () {
            send(this.game, 'player1', () => this.game.cardClicked('player1', this.batdrone.uuid));

            expect(this.player1.player.forcePassCount).toBe(2);
        });

        it('is made by answering a prompt', function () {
            send(this.game, 'player1', () => this.player1.clickPrompt('End Turn'));

            expect(this.player1.player.forcePassCount).toBe(0);
        });

        it('is made by playing a card', function () {
            send(this.game, 'player1', () => this.player1.playCreature('troll'));

            expect(this.player1.player.forcePassCount).toBe(0);
        });
    });

    describe('inactivity', function () {
        it('flags the active player once the game has waited 5 minutes on them', function () {
            this.player1.player.awaitedSince = Date.now() - minutes(6);
            this.player1.player.lastEventAt = Date.now() - minutes(6);

            expect(this.game.checkInactivity()).toBe(true);
            expect(this.game.forcePassAvailable).toBe(true);
        });

        it('does not flag the active player while the game waits on their opponent', function () {
            this.player1.player.awaitedSince = undefined;
            this.player1.player.lastEventAt = Date.now() - minutes(10);
            this.player2.player.awaitedSince = Date.now() - minutes(10);

            expect(this.game.checkInactivity()).toBe(false);
            expect(this.game.forcePassAvailable).toBe(false);
        });

        it("counts from the active player's last action", function () {
            this.player1.player.awaitedSince = Date.now() - minutes(10);
            this.player1.player.lastEventAt = Date.now() - minutes(1);

            expect(this.game.checkInactivity()).toBe(false);
        });
    });
});

describe('a move while choosing cards', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                house: 'mars',
                hand: ['battle-fleet', 'zorg', 'combat-pheromones']
            },
            player2: {}
        });
        this.player1.play(this.battleFleet);
        this.player1.player.forcePassCount = 2;
    });

    it('is not made by selecting cards, as a long choice keeps the opponent waiting too', function () {
        const before = this.game.moveMarker('player1');
        this.player1.clickCard(this.zorg);
        this.game.noteMoveSince('player1', before);

        expect(this.player1.player.forcePassCount).toBe(2);
    });

    it('is made by finishing the choice', function () {
        this.player1.clickCard(this.zorg);
        const before = this.game.moveMarker('player1');
        this.player1.clickPrompt('Done');
        this.game.noteMoveSince('player1', before);

        expect(this.player1.player.forcePassCount).toBe(0);
    });
});
