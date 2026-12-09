import { useDndMonitor, useDroppable } from '@dnd-kit/core';
import { useUniqueId } from '@dnd-kit/utilities';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { canDrop as canDropOn, canUse, slipDistance } from './dropTargets';

const flankLabels = {
    left: 'Left flank',
    right: 'Right flank'
};
const shortLabels = {
    play: 'Play',
    left: 'Left',
    right: 'Right',
    upgrade: 'Upgrade'
};
const middleWidth = 40;
const flankWidth = (100 - middleWidth) / 2;

const zoneLayout = (middles, alone) => {
    if (alone) {
        return [
            { flank: 'left', label: 'play', middle: true },
            { flank: 'upgrade', short: true, style: { left: '50%' } }
        ];
    }
    if (middles.length === 0) {
        return [{ flank: 'left' }, { flank: 'right' }];
    }
    const width = middleWidth / middles.length;
    return [
        { flank: 'left', style: { width: `${flankWidth}%` }, short: true },
        ...middles.map((flank, index) => ({
            flank,
            middle: true,
            style: { width: `${width}%`, left: `${flankWidth + index * width}%` }
        })),
        { flank: 'right', style: { width: `${flankWidth}%` }, short: true }
    ];
};

const ZoneLabel = ({ flank, short }) => {
    const { t } = useTranslation();
    if (flank === 'deploy-left') {
        return `◀ ${t('Deploy')}`;
    }
    if (flank === 'deploy-right') {
        return `${t('Deploy')} ▶`;
    }
    return t(short ? shortLabels[flank] : flankLabels[flank]);
};

const UseZone = ({ use, label, half }) => {
    const { t } = useTranslation();
    const { active, isOver, setNodeRef } = useDroppable({
        id: useUniqueId(`drop-${use}`),
        data: { source: use }
    });
    const drag = active?.data.current;
    const [clear, setClear] = useState(false);
    useDndMonitor({
        onDragMove: ({ delta }) => setClear(Math.hypot(delta.x, delta.y) >= slipDistance)
    });

    return (
        <div
            ref={setNodeRef}
            className={classNames('drop-target use-zone', `use-${use}`, { half })}
        >
            <div
                className={classNames('overlay', {
                    'drop-ok': isOver && clear && canDropOn({ ...drag, target: use })
                })}
            />
            <span className='flank-label'>{t(label)}</span>
        </div>
    );
};

const UseZones = ({ card }) => {
    const reaps = canUse(card, 'reap');
    const acts = canUse(card, 'action');
    const both = reaps && acts;

    return (
        <>
            {reaps && (
                <UseZone use='reap' label={card.uses.reap ? 'Reap' : 'Remove stun'} half={both} />
            )}
            {acts && <UseZone use='action' label='Action' half={both} />}
        </>
    );
};

const Droppable = ({
    children,
    className: outerClass,
    source,
    flank,
    creatureCount = 0,
    mine = false,
    label,
    middle = false,
    short = false,
    style
}) => {
    const { active, isOver, setNodeRef } = useDroppable({
        id: useUniqueId(`drop-${source}${flank ? `-${flank}` : ''}`),
        data: { source, at: flank }
    });
    const drag = active?.data.current;
    const canDrop =
        !!drag &&
        canDropOn({
            card: drag.card,
            source: drag.source,
            target: source,
            manualMode: drag.manualMode
        });
    const creature = canDrop && drag.card.type === 'creature';
    const asUpgrade = creature && !drag.manualMode && !!drag.card.canPlayAsUpgrade;
    // A card played as an upgrade can go on an opponent's creature, so it splits even an empty battleline
    const split = mine && creature && (creatureCount > 0 || asUpgrade);
    // Deploying needs a creature on each side of the new one
    const deploy = split && creatureCount > 1 && (drag.card.canDeploy || !!drag.manualMode);
    const middles = [
        ...(deploy ? ['deploy-left', 'deploy-right'] : []),
        ...(asUpgrade ? ['upgrade'] : [])
    ];
    const using = mine && drag?.source === 'play area' && !drag.manualMode && canUse(drag.card);

    const className = classNames('overlay', {
        'drop-ok': isOver && canDrop,
        'no-drop': isOver && !canDrop && source !== drag?.source,
        'can-drop': !isOver && canDrop && !split,
        [source]: true
    });

    const dropClass = classNames('drop-target', outerClass, {
        [source]: source !== 'play area',
        'flank-zone': flank,
        [`flank-${flank}`]: ['left', 'right'].includes(flank),
        'flank-middle': middle
    });

    return (
        <div className={dropClass} ref={setNodeRef} style={style}>
            <div className={className} />
            {flank && (
                <span className='flank-label'>
                    <ZoneLabel flank={label || flank} short={short || middle} />
                </span>
            )}
            {split &&
                zoneLayout(middles, creatureCount === 0).map((zone) => (
                    <Droppable key={zone.flank} source={source} {...zone} />
                ))}
            {using && <UseZones card={drag.card} />}
            {children}
        </div>
    );
};

export default Droppable;
