import { faForwardStep } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { motionOff } from '../../../flip';
import Icon from '../../Icon';
import { cardHoverStore } from '../cardHoverStore';
import Messages from '../Messages';
import { logTiming } from './useLogFeed';

const LogText = ({ entry, hurry, onHold }) => {
    const boxRef = useRef(null);
    const textRef = useRef(null);
    const run = useRef(null);
    const hurryRef = useRef(hurry);
    hurryRef.current = hurry;
    // Once per line: being held gives the line a new entry, which must not start it scrolling again
    const { id } = entry;
    useLayoutEffect(() => {
        const box = boxRef.current;
        const text = textRef.current;
        if (!box || !text) {
            return;
        }
        const over = text.scrollWidth - box.clientWidth;
        const fade = (edge, on) => box.toggleAttribute(`data-fade-${edge}`, on);
        fade('start', false);
        fade('end', over > 1);
        if (over <= 1 || motionOff()) {
            return;
        }
        const hurried = hurryRef.current;
        const pause = hurried ? logTiming.queuedScrollPause : logTiming.scrollPause;
        const speed = hurried ? logTiming.queuedScrollSpeed : logTiming.scrollSpeed;
        const duration = (over / speed) * 1000;
        onHold(id, pause + duration + pause);
        const animation = text.animate(
            [{ transform: 'translateX(0)' }, { transform: `translateX(${-over}px)` }],
            { duration, delay: pause, easing: 'linear', fill: 'forwards' }
        );
        run.current = { animation, start: performance.now(), pause, duration, hurried };
        let frame = requestAnimationFrame(function moving() {
            if (animation.currentTime >= pause) {
                fade('start', true);
            } else {
                frame = requestAnimationFrame(moving);
            }
        });
        animation.finished.then(() => fade('end', false)).catch(() => {});
        return () => {
            cancelAnimationFrame(frame);
            animation.cancel();
            run.current = null;
        };
    }, [id, onHold]);

    useEffect(() => {
        const current = run.current;
        if (!hurry || !current || current.hurried) {
            return;
        }
        current.hurried = true;
        const elapsed = performance.now() - current.start;
        const left = current.pause + current.duration - elapsed;
        if (left <= 0) {
            return;
        }
        const rate = logTiming.queuedScrollSpeed / logTiming.scrollSpeed;
        current.animation.updatePlaybackRate(rate);
        onHold(id, elapsed + left / rate + logTiming.queuedScrollPause);
    }, [hurry, id, onHold]);

    return (
        <div ref={boxRef} className='log-fade min-w-0 flex-1 overflow-hidden'>
            <div ref={textRef} className='log-text mx-auto w-max whitespace-nowrap'>
                <Messages
                    messages={[entry.message]}
                    onCardMouseOver={cardHoverStore.show}
                    onCardMouseOut={cardHoverStore.clear}
                />
            </div>
        </div>
    );
};

const LogLine = ({ feed }) => {
    const { t } = useTranslation();
    const ref = useRef(null);
    useLayoutEffect(() => {
        if (!motionOff()) {
            ref.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
                duration: logTiming.fade,
                easing: 'ease-in-out'
            });
        }
    }, [feed.current.id]);

    return (
        <div ref={ref} data-log-line='' className='log-line'>
            <button
                type='button'
                title={t('Next')}
                onClick={feed.skip}
                className='flex h-full min-w-0 flex-1 items-center'
            >
                <LogText entry={feed.current} hurry={feed.queued > 0} onHold={feed.hold} />
            </button>
            <button
                type='button'
                data-log-skip=''
                title={t('Skip this line')}
                onClick={feed.skip}
                className='log-skip'
            >
                <Icon icon={faForwardStep} />
                {feed.queued > 0 && (
                    <span data-log-queued='' className='log-queued'>
                        {feed.queued > 99 ? '99+' : feed.queued}
                    </span>
                )}
            </button>
        </div>
    );
};

export const TrackOrLog = ({ feed, children }) => (
    <div className={classNames('track-or-log', { 'showing-log': !!feed.current })}>
        {children}
        {feed.current && <LogLine key={feed.current.id} feed={feed} />}
    </div>
);
