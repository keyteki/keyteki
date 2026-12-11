/**
 * The houses of a just played creature paired with those of each neighbor it was played next to.
 * A creature that has since left play counts with the houses it had when the creature was played.
 */
const playedAdjacentHouses = (event) => {
    const { houses, neighbors = [], neighborHouses } = event.putIntoPlayEvent ?? {};
    const housesOf = (card, whenPlayed) =>
        card.location === 'play area' ? card.getHouses() : whenPlayed;

    return neighbors.map((neighbor, index) => ({
        played: housesOf(event.card, houses),
        neighbor: housesOf(neighbor, neighborHouses[index])
    }));
};

module.exports = playedAdjacentHouses;
