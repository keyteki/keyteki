import { useDroppable } from '@dnd-kit/core';
import { useUniqueId } from '@dnd-kit/utilities';
import classNames from 'classnames';
import React from 'react';

import { canDrop as canDropOn } from './dropTargets';

const Droppable = ({ children, className: outerClass, source }) => {
    const { active, isOver, setNodeRef } = useDroppable({
        id: useUniqueId(`drop-${source}`),
        data: { source }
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

    const className = classNames('overlay', {
        'drop-ok': isOver && canDrop,
        'no-drop': isOver && !canDrop && source !== drag?.source,
        'can-drop': !isOver && canDrop,
        [source]: true
    });

    const dropClass = classNames('drop-target', outerClass, {
        [source]: source !== 'play area'
    });

    return (
        <div className={dropClass} ref={setNodeRef}>
            <div className={className} />
            {children}
        </div>
    );
};

export default Droppable;
