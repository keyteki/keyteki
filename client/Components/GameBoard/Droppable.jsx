import { useDroppable } from '@dnd-kit/core';
import { useUniqueId } from '@dnd-kit/utilities';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { canDrop as canDropOn } from './dropTargets';

const Droppable = ({ children, className: outerClass, source, flank, flanks }) => {
    const { t } = useTranslation();
    const { active, isOver, setNodeRef } = useDroppable({
        id: useUniqueId(`drop-${source}${flank ? `-${flank}` : ''}`),
        data: { source, flank }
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
    const split = flanks && canDrop && drag.card.type === 'creature';

    const className = classNames('overlay', {
        'drop-ok': isOver && canDrop,
        'no-drop': isOver && !canDrop && source !== drag?.source,
        'can-drop': !isOver && canDrop && !split,
        [source]: true
    });

    const dropClass = classNames('drop-target', outerClass, {
        [source]: source !== 'play area',
        'flank-zone': flank,
        [`flank-${flank}`]: flank
    });

    return (
        <div className={dropClass} ref={setNodeRef}>
            <div className={className} />
            {flank && (
                <span className='flank-label'>
                    {flank === 'left' ? t('Left flank') : t('Right flank')}
                </span>
            )}
            {split && (
                <>
                    <Droppable source={source} flank='left' />
                    <Droppable source={source} flank='right' />
                </>
            )}
            {children}
        </div>
    );
};

export default Droppable;
