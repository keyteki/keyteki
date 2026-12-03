import React from 'react';

const maxLayers = 6;
const steps = [1, 4, 10, 20, 30, 40];
const stepPx = 1.2;

const depthLayers = (count) => steps.filter((step) => count >= step).length;

export const pileRise = (count) => `calc(var(--fit, 1) * ${depthLayers(count) * stepPx}px)`;

const PileDepth = ({ count }) => {
    const layers = depthLayers(count);

    return (
        <>
            {Array.from({ length: maxLayers }, (_, height) => (
                <div
                    key={height}
                    aria-hidden
                    className='pointer-events-none absolute inset-0 rounded-[calc(var(--fit,1)*6px)] border-b border-black/60 transition-opacity'
                    style={{
                        opacity: height < layers ? 1 : 0,
                        translate: `0 calc(var(--fit, 1) * ${-height * stepPx}px)`,
                        background: height % 2 ? '#5d5d5d' : '#4b4b4b'
                    }}
                />
            ))}
        </>
    );
};

export default PileDepth;
