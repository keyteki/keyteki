import React from 'react';
import classNames from 'classnames';

// Must stay in step with TagColours in server/services/DeckTagService.js
export const TagColours = {
    red: 'bg-red-500',
    orange: 'bg-orange-500',
    yellow: 'bg-yellow-400',
    green: 'bg-green-500',
    teal: 'bg-teal-500',
    blue: 'bg-sky-500',
    purple: 'bg-violet-500',
    pink: 'bg-pink-500'
};

export const TagDot = ({ colour, className }) => (
    <span
        aria-hidden
        className={classNames(
            'inline-block size-2 shrink-0 rounded-full',
            TagColours[colour],
            className
        )}
    />
);

const DeckTag = ({ tag, className }) => (
    <span
        className={classNames(
            'inline-flex max-w-full items-center gap-1.5 border border-gold-hair px-1.5 py-px text-xs text-ink-dim',
            className
        )}
    >
        <TagDot colour={tag.colour} />
        <span className='truncate'>{tag.name}</span>
    </span>
);

export default DeckTag;
