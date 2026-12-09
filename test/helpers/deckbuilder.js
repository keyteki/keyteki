const fs = require('fs');
const path = require('path');

const { matchCardByNameAndPack } = require('./cardutil.js');

const PathToSubModulePacks = path.join(__dirname, '../../master-vault-data/packs');

const defaultFiller = {
    brobnar: 'anger',
    dis: 'hand-of-dis',
    ekwidon: 'corner-the-market',
    geistoid: 'echofly',
    logos: 'foggify',
    mars: 'ammonia-clouds',
    ouboros: 'doze-wing',
    redemption: 'redeemer-amara',
    sanctum: 'champion-anaphiel',
    shadows: 'macis-asp',
    unfathomable: 'hookmaster',
    untamed: 'ancient-bear',
    staralliance: 'explo-rover',
    saurian: 'tricerian-legionary',
    skyborn: 'prop-dusting'
};
const minDeck = 15;
const fillerHouses = ['untamed', 'sanctum', 'shadows'];

const maverickHouses = ['redemption'];

class DeckBuilder {
    constructor() {
        this.cardsByCode = this.loadCards(PathToSubModulePacks);
        this.cards = Object.values(this.cardsByCode);
    }

    loadCards(directory) {
        const cards = {};

        const jsonPacks = fs.readdirSync(directory).filter((file) => file.endsWith('.json'));

        for (const file of jsonPacks) {
            const pack = require(path.join(directory, file));

            for (const card of pack.cards) {
                // Ignore with cards that changed house in a later set.
                if (maverickHouses.includes(card.house) && card.id in cards) {
                    continue;
                }

                cards[card.id] = card;
            }
        }

        return cards;
    }

    /*
        options: as player1 and player2 are described in setupTest #1514
    */
    customDeck(player = {}) {
        let deck = [];

        for (const zone of ['deck', 'hand', 'inPlay', 'discard', 'archives']) {
            if (Array.isArray(player[zone])) {
                if (player[zone]) {
                    // Token cards are defined as 'token name:card name'
                    deck = deck.concat(
                        player[zone].map((c) => (c.includes(':') ? c.split(':')[1] : c))
                    );
                }
            }
        }

        let houses = [];
        for (const label of deck) {
            const card = this.getCard(label);
            if (!houses.includes(card.house.toLowerCase())) {
                houses.push(card.house.toLowerCase());
            }
        }

        const missingHouses = 3 - houses.length;
        if (missingHouses < 0) {
            throw new Error('More than 3 houses present');
        } else if (missingHouses > 0) {
            houses = houses.concat(
                fillerHouses.filter((h) => !houses.includes(h)).slice(0, missingHouses)
            );
        }

        while (deck.length < minDeck) {
            deck = deck.concat(defaultFiller[houses[0]]);
        }

        return this.buildDeck(
            houses,
            player.token,
            player.prophecies,
            deck,
            player.name + "'s deck"
        );
    }

    buildDeck(houses, token, prophecies, cardLabels, name) {
        const cardCounts = {};
        for (const label of cardLabels) {
            const cardData = this.getCard(label);
            if (cardCounts[cardData.id]) {
                cardCounts[cardData.id].count++;
            } else {
                cardCounts[cardData.id] = {
                    count: 1,
                    card: cardData,
                    id: cardData.id
                };
            }
        }

        if (token) {
            const cardData = this.getCard(token);
            if (cardData.type === 'token creature') {
                cardCounts[cardData.id] = {
                    count: 1,
                    card: cardData,
                    id: cardData.id,
                    isNonDeck: true
                };
            } else {
                throw `Not a token creature: ${cardData.id}`;
            }
        }

        for (const prophecy of prophecies || []) {
            const prophecyCard = this.getCard(prophecy);
            if (prophecyCard.type === 'prophecy') {
                if (cardCounts[prophecyCard.id]) {
                    cardCounts[prophecyCard.id].count++;
                } else {
                    cardCounts[prophecyCard.id] = {
                        count: 1,
                        card: prophecyCard,
                        id: prophecyCard.id,
                        prophecy: true,
                        isNonDeck: true
                    };
                }
            } else {
                throw `Not a prophecy: ${prophecyCard.id}`;
            }
        }

        return {
            houses: houses,
            cards: Object.values(cardCounts),
            name: name
        };
    }

    getCard(idOrLabelOrName) {
        if (this.cards[idOrLabelOrName]) {
            return this.cards[idOrLabelOrName];
        }

        const cardsByName = this.cards.filter(matchCardByNameAndPack(idOrLabelOrName));

        if (cardsByName.length === 0) {
            throw new Error(`Unable to find any card matching ${idOrLabelOrName}`);
        }

        if (cardsByName.length > 1) {
            const matchingLabels = cardsByName
                .map((card) => `${card.name} (${card.pack_code})`)
                .join('\n');
            throw new Error(
                `Multiple cards match the name ${idOrLabelOrName}. Use one of these instead:\n${matchingLabels}`
            );
        }

        cardsByName[0].enhancements = null;

        return cardsByName[0];
    }
}

module.exports = DeckBuilder;
