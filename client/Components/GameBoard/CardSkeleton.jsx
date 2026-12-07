import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

const house = { box: [3, 2, 17, 12], shape: 'circle' };
const title = { box: [22, 4, 56, 6], shape: 'bar' };
const templates = {
    creature: [
        house,
        title,
        { box: [6, 13, 88, 42], shape: 'art' },
        { box: [24, 57, 52, 4], shape: 'bar' },
        { box: [8, 63, 84, 26], shape: 'text', lines: 3 },
        { box: [3, 86, 15, 11], shape: 'shield' },
        { box: [82, 86, 15, 11], shape: 'circle' }
    ],
    artifact: [
        house,
        title,
        { box: [6, 13, 88, 42], shape: 'art' },
        { box: [24, 57, 52, 4], shape: 'bar' },
        { box: [8, 63, 84, 30], shape: 'text', lines: 4 }
    ],
    action: [
        house,
        title,
        { box: [6, 13, 88, 40], shape: 'oval' },
        { box: [24, 55, 52, 4], shape: 'bar' },
        { box: [8, 61, 84, 32], shape: 'text', lines: 4 }
    ],
    upgrade: [
        house,
        title,
        { box: [6, 13, 88, 40], shape: 'art' },
        { box: [24, 55, 52, 4], shape: 'bar' },
        { box: [8, 61, 84, 32], shape: 'text', lines: 4 }
    ]
};

const shapeClass = {
    art: 'rounded-sm bg-ink/12',
    oval: 'rounded-[50%] bg-ink/12',
    circle: 'rounded-full bg-ink/20',
    shield: 'rounded-b-[45%] rounded-t-sm bg-ink/20',
    bar: 'rounded-full bg-ink/20',
    text: 'flex flex-col justify-center gap-[12%] rounded-sm bg-ink/8 px-[6%]'
};

const lineWidths = ['90%', '100%', '80%', '65%'];

const Part = ({ box: [left, top, width, height], shape, lines }) => (
    <div
        className={classNames('absolute', shapeClass[shape])}
        style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
    >
        {lines &&
            lineWidths
                .slice(0, lines)
                .map((lineWidth, index) => (
                    <div
                        key={index}
                        className='h-[9%] min-h-px rounded-full bg-ink/20'
                        style={{ width: lineWidth }}
                    />
                ))}
    </div>
);

export const CardSkeleton = ({ type }) => (
    <div
        aria-hidden
        data-card-skeleton={type ?? ''}
        className='pointer-events-none absolute inset-0 rounded-[inherit] border border-edge bg-panel'
    >
        <div className='absolute inset-0 animate-pulse'>
            {(templates[type] || templates.action).map((part, index) => (
                <Part key={index} {...part} />
            ))}
        </div>
    </div>
);

// Shown when a card's image is slow or fails, so the card can still be told apart
export const CardFallback = ({ name, slow }) => {
    const { t } = useTranslation();

    return (
        <div
            data-card-fallback={slow ? 'slow' : 'failed'}
            className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[6%] overflow-hidden rounded-[inherit] border border-edge bg-panel p-[8%] text-center text-ink'
        >
            <span className='line-clamp-3 text-[calc(var(--fit,1)*10px)] font-semibold leading-tight'>
                {name}
            </span>
            <span className='text-[calc(var(--fit,1)*8px)] text-ink-dim'>
                {slow ? t('Image loading slowly') : t('Image failed to load')}
            </span>
        </div>
    );
};
