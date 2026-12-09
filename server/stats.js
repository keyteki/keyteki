/*eslint no-console: 0*/

const monk = require('monk');

const Constants = require('./constants.js');
const GameService = require('./services/GameService.js');
const config = require('config');

const bannedDecks = [
    'flaregas-spawn-of-conflascoot',
    'thomsen-of-trinitop',
    'khyrmn-hierophant-of-the-nihilistic-haunt'
];

const db = monk(config.dbPath);
const gameService = new GameService(db);

const start = new Date('2018-08-26T13:00:00');
const end = new Date();
//console.info('Running stats between', args[0], 'and', args[1]);
console.info('Running stats between', start, 'and', end);

gameService
    .getAllGames(start, end)
    .then((games) => {
        const rejected = { singlePlayer: 0, noWinner: 0, banned: 0, mirror: 0 };

        console.info('' + games.length, 'total games');

        const players = {};
        const decks = {};
        const fpWinRates = { first: 0, second: 0 };
        const houses = {};
        for (const house of Constants.Houses) {
            houses[house] = { name: house, wins: 0, losses: 0 };
        }

        for (const game of games) {
            if (!game.players || Object.keys(game.players).length !== 2) {
                rejected.singlePlayer++;

                continue;
            }

            if (!game.winner) {
                rejected.noWinner++;

                continue;
            } else if (game.players.some((player) => bannedDecks.includes(player.deck))) {
                rejected.banned++;
                continue;
            } else if (game.players[0].deck === game.players[1].deck) {
                rejected.mirror++;
                continue;
            }

            if (
                (game.players[0].turns === game.players[1].turns) ===
                (game.winner === game.players[0].name)
            ) {
                fpWinRates.first++;
            } else {
                fpWinRates.second++;
            }

            for (const player of game.players) {
                if (!players[player.name]) {
                    players[player.name] = { name: player.name, wins: 0, losses: 0 };
                }

                if (!decks[player.deck]) {
                    decks[player.deck] = { name: player.deck, wins: 0, losses: 0 };
                }

                const playerStat = players[player.name];
                const deckStat = decks[player.deck];

                if (player.name === game.winner) {
                    playerStat.wins++;
                    deckStat.wins++;
                    for (const house of player.houses) {
                        houses[house].wins++;
                    }
                } else {
                    playerStat.losses++;
                    deckStat.losses++;
                    for (const house of player.houses) {
                        houses[house].losses++;
                    }
                }
            }
        }

        const winners = Object.values(players)
            .sort((a, b) => b.wins - a.wins)
            .slice(0, 10);

        const winRates = winners.map((player) => {
            const games = player.wins + player.losses;

            return {
                name: player.name,
                wins: player.wins,
                losses: player.losses,
                winRate: Math.round((player.wins / games) * 100)
            };
        });

        const winRateStats = winRates.sort((a, b) => b.winRate - a.winRate).slice(0, 10);

        const deckWinRates = Object.values(decks).map((deck) => {
            const games = deck.wins + deck.losses;

            return {
                name: deck.name,
                wins: deck.wins,
                losses: deck.losses,
                winRate: Math.round((deck.wins / games) * 100)
            };
        });

        const houseWinRates = Object.values(houses).map((house) => {
            const games = house.wins + house.losses;

            return {
                name: house.name,
                wins: house.wins,
                losses: house.losses,
                winRate: Math.round((house.wins / games) * 100)
            };
        });

        const deckWinRateStats = [...deckWinRates].sort((a, b) => b.winRate - a.winRate);

        console.info('### Top 10\n\nName | Number of wins\n----|----------------');

        for (const winner of winners) {
            console.info(winner.name, ' | ', winner.wins);
        }

        console.info(
            '### Top 10 by winrate\n\nName | Number of wins | Number of losses | Win Rate\n----|-------------|------------------|--------'
        );

        for (const winner of winRateStats) {
            console.info(
                winner.name,
                ' | ',
                winner.wins,
                ' | ',
                winner.losses,
                ' | ',
                winner.winRate + '%'
            );
        }

        console.info(
            '### Deck win rates\n\nDeck | Number of wins | Number of losses | Win Rate\n----|-------------|------------------|--------'
        );

        for (const winner of deckWinRateStats) {
            console.info(
                winner.name,
                ' | ',
                winner.wins,
                ' | ',
                winner.losses,
                ' | ',
                winner.winRate + '%'
            );
        }

        console.info(
            '### House win rates\n\nHouse | Number of wins | Number of losses | Win Rate\n----|-------------|------------------|--------'
        );

        for (const house of houseWinRates) {
            console.info(
                house.name,
                ' | ',
                house.wins,
                ' | ',
                house.losses,
                ' | ',
                house.winRate + '%'
            );
        }

        console.info(
            'First Player win rate:',
            Math.round((fpWinRates.first / (fpWinRates.first + fpWinRates.second)) * 100) + '%'
        );

        console.info(rejected);
    })
    .then(() => db.close())
    .catch((error) => {
        console.log(error);
        db.close();
    });
