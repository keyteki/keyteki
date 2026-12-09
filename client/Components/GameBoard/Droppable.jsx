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
    left: 'Left',
    right: 'Right',
    upgrade: 'Upgrade'
};
const middleWidth = 40;
const flankWidth = (100 - middleWidth) / 2;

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
    middle = null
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
    const split = creatureCount > 0 && canDrop && drag.card.type === 'creature';
    // Deploying needs a creature on each side of the new one
    const deploy = split && creatureCount > 1 && (drag.card.canDeploy || !!drag.manualMode);
    const asUpgrade = split && !drag.manualMode && !!drag.card.canPlayAsUpgrade;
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
        'flank-middle': middle?.index !== undefined
    });
    const width =
        middle && (flank === 'left' || flank === 'right' ? flankWidth : middleWidth / middle.count);
    const style = middle && {
        width: `${width}%`,
        ...(middle.index !== undefined && { left: `${flankWidth + middle.index * width}%` })
    };

    return (
        <div className={dropClass} ref={setNodeRef} style={style || undefined}>
            <div className={className} />
            {flank && (
                <span className='flank-label'>
                    <ZoneLabel flank={flank} short={!!middle} />
                </span>
            )}
            {split && (
                <>
                    <Droppable
                        source={source}
                        flank='left'
                        middle={middles.length > 0 ? { count: middles.length } : null}
                    />
                    {middles.map((zone, index) => (
                        <Droppable
                            key={zone}
                            source={source}
                            flank={zone}
                            middle={{ count: middles.length, index }}
                        />
                    ))}
                    <Droppable
                        source={source}
                        flank='right'
                        middle={middles.length > 0 ? { count: middles.length } : null}
                    />
                </>
            )}
            {using && <UseZones card={drag.card} />}
            {children}
        </div>
    );
};

export default Droppable;
