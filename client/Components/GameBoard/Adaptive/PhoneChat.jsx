import classNames from 'classnames';
import React, { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

const smallest = 160;
const swipeDistance = 32;

const reachOf = () => {
    const midline = document.querySelector('.board-midline')?.getBoundingClientRect();
    return midline ? midline.top + midline.height / 2 : window.innerHeight / 2;
};

// Drops from the top as far as the midline, and no further than the keyboard. The visual viewport is what the
// keyboard leaves of the screen; the browser may also pan it to show the text box.
const PhoneChat = ({ open, onClose, children }) => {
    const { t } = useTranslation();
    const ref = useRef(null);

    useLayoutEffect(() => {
        const element = ref.current;
        const visual = window.visualViewport;
        if (!element) {
            return;
        }
        const fit = () => {
            const top = visual ? Math.max(0, visual.offsetTop) : 0;
            const bottom = visual ? visual.offsetTop + visual.height : window.innerHeight;
            const end = Math.min(reachOf(), bottom);
            element.style.top = `${top}px`;
            element.style.height = `${Math.max(end - top, Math.min(smallest, bottom - top))}px`;
        };
        let settling = 0;
        // The keyboard settles after the focus moves, and not every browser reports each step of it
        const fitWhileSettling = () => {
            cancelAnimationFrame(settling);
            const until = performance.now() + 1000;
            const step = () => {
                fit();
                if (performance.now() < until) {
                    settling = requestAnimationFrame(step);
                }
            };
            step();
        };
        fit();
        visual?.addEventListener('resize', fit);
        visual?.addEventListener('scroll', fit);
        window.addEventListener('resize', fit);
        document.addEventListener('focusin', fitWhileSettling);
        document.addEventListener('focusout', fitWhileSettling);
        return () => {
            cancelAnimationFrame(settling);
            visual?.removeEventListener('resize', fit);
            visual?.removeEventListener('scroll', fit);
            window.removeEventListener('resize', fit);
            document.removeEventListener('focusin', fitWhileSettling);
            document.removeEventListener('focusout', fitWhileSettling);
        };
    }, [open]);

    const swipe = useRef(null);
    return (
        <div
            ref={ref}
            role='dialog'
            aria-label={t('Chat')}
            aria-hidden={!open}
            inert={!open}
            data-open={open ? '' : undefined}
            className={classNames('board-phone-chat', { open })}
        >
            <div className='board-phone-chat-body'>{children}</div>
            <button
                type='button'
                aria-label={t('Close')}
                title={t('Close')}
                className='board-phone-chat-handle'
                onClick={onClose}
                onTouchStart={(event) => {
                    swipe.current = event.touches[0]?.clientY ?? null;
                }}
                onTouchEnd={(event) => {
                    const start = swipe.current;
                    const end = event.changedTouches[0]?.clientY;
                    swipe.current = null;
                    if (start !== null && end !== undefined && start - end > swipeDistance) {
                        event.preventDefault();
                        onClose();
                    }
                }}
            >
                <span />
            </button>
        </div>
    );
};

export default PhoneChat;
