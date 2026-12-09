// The last value each counter on the board showed, by card and counter. A card that moves is drawn again from
// scratch, so its counters would otherwise look newly placed. Counters on the board when it is first drawn were
// already there.
const values = new Map();
const holders = new Map();
let boardShown = false;

export const showBoard = () => {
    boardShown = true;
};

export const forgetBoard = () => {
    boardShown = false;
    values.clear();
    holders.clear();
};

export const remember = (id, value) => values.set(id, value);

export const hold = (id) => holders.set(id, (holders.get(id) ?? 0) + 1);

export const release = (id) => {
    holders.set(id, (holders.get(id) ?? 1) - 1);
    setTimeout(() => {
        if (!holders.get(id)) {
            holders.delete(id);
            values.delete(id);
        }
    }, 0);
};

export const firstSight = (id, value, countsUp) => {
    if (values.has(id)) {
        return { previous: values.get(id), shown: value };
    }
    if (!boardShown) {
        return { previous: value, shown: value };
    }
    const countFrom = countsUp && typeof value === 'number' && value > 1 ? 1 : value;
    return { previous: undefined, placed: true, shown: countFrom };
};
