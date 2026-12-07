import React from 'react';
import classNames from 'classnames';

const facets = [
    ['7 0.5 1.4 3.75 7 7', 'var(--gem-light)'],
    ['7 0.5 12.6 3.75 7 7', 'var(--gem-hi)'],
    ['1.4 3.75 1.4 10.25 7 7', 'var(--gem-mid)'],
    ['12.6 3.75 12.6 10.25 7 7', 'var(--gem-dark)'],
    ['1.4 10.25 7 13.5 7 7', 'var(--gem-mid)'],
    ['12.6 10.25 7 13.5 7 7', 'var(--gem-dark)']
];

const Gem = ({ size = 14, glow = true, className, style, label }) => (
    <svg
        width={size}
        height={size}
        viewBox='0 0 14 14'
        className={classNames('flex-none', className)}
        style={{ filter: glow ? 'var(--gem-glow)' : undefined, ...style }}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
    >
        {facets.map(([points, fill]) => (
            <polygon key={points} points={points} fill={fill} />
        ))}
    </svg>
);

export default Gem;
