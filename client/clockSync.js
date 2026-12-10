const maxSamples = 12;
const slack = 50;

let samples = [];
let offset = 0;

export const resetClockSync = () => {
    samples = [];
    offset = 0;
};

export const dropClockSamples = () => {
    samples = [];
};

export const addClockSample = ({ sent, received, serverTime }) => {
    if (!Number.isFinite(serverTime) || received < sent) {
        return;
    }
    const sample = {
        offset: serverTime - (sent + received) / 2,
        error: (received - sent) / 2
    };
    // Further apart than both could be wrong, so a clock was changed and the older samples no longer hold
    const changed = samples.some(
        (other) => Math.abs(other.offset - sample.offset) > other.error + sample.error + slack
    );
    samples = [...(changed ? [] : samples), sample].slice(-maxSamples);
    offset = samples.reduce((best, each) => (each.error <= best.error ? each : best)).offset;
};

export const serverNow = () => Date.now() + offset;
