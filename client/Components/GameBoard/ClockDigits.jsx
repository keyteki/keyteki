import React from 'react';

// Each digit has its own cell, as the site's font has no tabular figures to keep the time's width
const ClockDigits = ({ time }) => (
    <span role='timer' aria-label={time} className='inline-flex shrink-0'>
        {[...time].map((character, index) => (
            <span
                // Counted from the right, so cells keep their keys when the hours appear
                key={time.length - index}
                aria-hidden
                className={character === ':' ? 'w-[0.3em] text-center' : 'w-[0.68em] text-center'}
            >
                {character}
            </span>
        ))}
    </span>
);

export default ClockDigits;
