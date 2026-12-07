import { faTimes } from '@fortawesome/free-solid-svg-icons';
import React, { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';

import Icon from '../Icon';
import { dropPanel, raisePanel } from './panelStack';
import { useDragMove } from './useDragMove';

const anchorGap = 10;

const anchorRect = (panel) => {
    for (let element = panel.parentElement; element; element = element.parentElement) {
        const rect = element.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            return rect;
        }
    }
};

const MovablePanel = ({ children, name, storageName = name, onCloseClick, side, title, size }) => {
    const { t } = useTranslation();
    const { panelRef, handleRef } = useDragMove({
        storageKey: `${storageName}-${side}`,
        getDefaultPosition: (panel) => {
            const anchor = anchorRect(panel);
            if (!anchor) {
                return {
                    x: window.innerWidth / 2 - panel.offsetWidth / 2,
                    y: window.innerHeight / 2 - panel.offsetHeight / 2
                };
            }

            return {
                x: anchor.left + anchor.width / 2 - panel.offsetWidth / 2,
                y:
                    side === 'top'
                        ? anchor.bottom + anchorGap
                        : anchor.top - panel.offsetHeight - anchorGap
            };
        }
    });

    useLayoutEffect(() => {
        const panel = panelRef.current;
        if (!panel) {
            return;
        }
        const raise = () => raisePanel(panel);
        raise();
        panel.addEventListener('pointerdown', raise, true);
        return () => {
            panel.removeEventListener('pointerdown', raise, true);
            dropPanel(panel);
        };
    }, [panelRef]);

    return (
        <div
            ref={panelRef}
            data-popup=''
            className={`panel fixed left-0 top-0 flex flex-col overflow-hidden rounded-md border border-border/70 bg-[color:color-mix(in_oklab,var(--surface)_92%,transparent)] text-foreground ${size}`}
        >
            <div
                ref={handleRef}
                className='flex min-h-6 shrink-0 cursor-grab touch-none items-center justify-center gap-1 border-b border-border/70 bg-[color:color-mix(in_oklab,var(--brand)_10%,var(--surface))] px-2 py-1 text-[color:var(--brand)] select-none'
                onClick={(event) => event.stopPropagation()}
            >
                <span className='pointer-events-none flex-1 text-left text-base leading-none font-normal'>
                    {title}
                </span>
                <button
                    type='button'
                    aria-label={t('Close')}
                    data-no-drag
                    className='m-0 cursor-pointer border-0 bg-transparent p-0 leading-none text-inherit'
                    onClick={onCloseClick}
                >
                    <Icon icon={faTimes} />
                </button>
            </div>
            <div className='min-h-0 flex-1'>{children}</div>
        </div>
    );
};

export default MovablePanel;
