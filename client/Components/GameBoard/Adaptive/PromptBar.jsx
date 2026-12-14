import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { Spinner } from '@heroui/react';
import classNames from 'classnames';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import { Constants } from '../../../constants';
import { motionSettingOff } from '../../../flip';
import Icon from '../../Icon';
import { gameActionClass } from '../../Site/GameActionButton';
import Gem from '../../Site/Gem';
import { TurnSteps } from '../../Site/TurnTrack';
import CardImage from '../CardImage';
import { PromptLookup, PromptTargeting, usePromptActions } from '../usePromptActions';
import { useWaitingForServer } from '../serverWait';
import WaitingChip from '../WaitingChip';
import { TrackOrLog } from './LogFeed';
import { useLogFeed } from './useLogFeed';
import { useShrinkToFit } from './useShrinkToFit';
import { useRenderCount } from '../../../perf';

const keyIcons = Object.fromEntries(
    ['blue', 'red', 'yellow'].flatMap((color) => [
        [
            `forgedkey${color}`,
            new URL(`../../../assets/img/forgedkey${color}.png`, import.meta.url).href
        ],
        [
            `unforgedkey${color}`,
            new URL(`../../../assets/img/unforgedkey${color}.png`, import.meta.url).href
        ]
    ])
);

const stackedChips = 5;

const PhaseTrack = ({ phase }) => {
    const { t } = useTranslation();
    const trackRef = useRef(null);
    useShrinkToFit(trackRef, { key: phase });
    if (phase === 'setup') {
        return <div className='prompt-track'>{t('Setup')}</div>;
    }
    const current = TurnSteps.findIndex((step) => step.phases.includes(phase));

    return (
        <ol ref={trackRef} className='prompt-track'>
            {TurnSteps.map((step, index) => {
                const label = t(step.label);
                return (
                    <li
                        key={step.label}
                        aria-current={index === current ? 'step' : undefined}
                        className={classNames({
                            current: index === current,
                            past: current >= 0 && index < current
                        })}
                        title={label}
                    >
                        {index === current && <Gem size={9} />}
                        {/* Browser translation moves bare text, and inserting the gem before it then throws */}
                        <span className='contents'>{label}</span>
                    </li>
                );
            })}
        </ol>
    );
};

const ButtonIcon = ({ icon }) =>
    keyIcons[icon] ? (
        <img src={keyIcons[icon]} alt='' className='h-4.5 w-4.5 shrink-0' />
    ) : (
        <span className={`h-5 w-5 shrink-0 bg-cover bg-center bg-no-repeat icon-${icon}`} />
    );

const ShortcutKey = ({ shortcut }) =>
    shortcut ? <kbd className='prompt-key'>{shortcut}</kbd> : null;

const PendingSpinner = () => (
    <Spinner
        size='sm'
        color='current'
        className='prompt-pending pointer-events-none absolute right-1 top-1 size-3'
    />
);

const Chip = ({ button, full, onPress, onMouseOver, onMouseOut }) => (
    <button
        type='button'
        data-prompt-chip=''
        className={classNames(
            gameActionClass(button.cancel),
            'prompt-chip relative inline-flex items-center justify-center',
            { full }
        )}
        title={button.tooltip}
        disabled={button.disabled}
        data-disabled={button.disabled || undefined}
        onClick={(event) => onPress(button, event)}
        onMouseOver={
            button.card
                ? () =>
                      onMouseOver({
                          image: <CardImage card={{ ...button.card, location: 'zoom' }} />,
                          size: 'normal'
                      })
                : undefined
        }
        onMouseOut={button.card ? onMouseOut : undefined}
    >
        <ShortcutKey shortcut={button.shortcut} />
        {button.icon && <ButtonIcon icon={button.icon} />}
        <span className='truncate'>{button.text}</span>
        {button.pending && <PendingSpinner />}
    </button>
);

const houseColumns = (count) => (count <= 3 ? count : count === 4 ? 2 : 3);

const HouseChips = ({ buttons, onPress }) => {
    const { t } = useTranslation();
    const many = buttons.length > 6;
    const housesRef = useRef(null);
    useShrinkToFit(housesRef, {
        selector: '.prompt-house span',
        least: 0.7,
        key: buttons.map((button) => button.house).join(',')
    });

    return (
        <div
            ref={housesRef}
            className={classNames('prompt-houses', { many })}
            style={many ? undefined : { '--house-columns': houseColumns(buttons.length) }}
            data-prompt-houses=''
        >
            {buttons.map((button, index) => {
                const { house } = button;
                return (
                    <button
                        key={house ?? index}
                        type='button'
                        className={classNames(gameActionClass(false), 'prompt-house')}
                        disabled={button.disabled}
                        data-disabled={button.disabled || undefined}
                        onClick={(event) => onPress(button, event)}
                    >
                        <ShortcutKey shortcut={button.shortcut} />
                        <img src={Constants.HouseIconPaths[house]} alt='' />
                        <span>{t(house)}</span>
                        {button.pending && <PendingSpinner />}
                    </button>
                );
            })}
        </div>
    );
};

// Options that fit go in one row; the rest stack, a full width each, with More after the first few
const useChipsShown = (measureRef, count, deps) => {
    const [layout, setLayout] = useState({ shown: count, stacked: false });
    useLayoutEffect(() => {
        const box = measureRef.current;
        if (!box) {
            return;
        }
        const measure = () => {
            const chips = [...box.querySelectorAll('[data-prompt-chip]')];
            const oneRow = new Set(chips.map((chip) => chip.offsetTop)).size <= 1;
            const shown = oneRow || chips.length <= stackedChips ? chips.length : stackedChips - 1;
            setLayout((current) =>
                current.shown === shown && current.stacked === !oneRow
                    ? current
                    : { shown, stacked: !oneRow }
            );
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        return () => observer.disconnect();
        // eslint-disable-next-line @eslint-react/exhaustive-deps
    }, deps);
    return layout;
};

const MorePanel = ({ heading, onClose, children }) => {
    const { t } = useTranslation();
    return (
        <div className='prompt-more' role='dialog' aria-label={t('More')}>
            <div className='prompt-more-head'>
                <div className='min-w-0 flex-1 text-center'>{heading}</div>
                <button
                    type='button'
                    className='prompt-more-close'
                    aria-label={t('Close')}
                    onClick={onClose}
                >
                    <Icon icon={faXmark} />
                </button>
            </div>
            <div className='prompt-more-body'>{children}</div>
        </div>
    );
};

// Keep in step with .prompt-options in tailwind.css
const dockRowRem = 2;
const lineRest = 1600;
const lineSpeed = 18;

// One line of text; longer text rolls up through its lines and back, as the dock has room for one
const OneLine = ({ className, text, children }) => {
    const boxRef = useRef(null);
    const innerRef = useRef(null);
    useLayoutEffect(() => {
        const box = boxRef.current;
        const inner = innerRef.current;
        if (!box || !inner) {
            return;
        }
        let animation = null;
        const run = () => {
            animation?.cancel();
            const over = inner.offsetHeight - box.clientHeight;
            box.toggleAttribute('data-scrolls', over > 1);
            if (over <= 1 || motionSettingOff()) {
                return;
            }
            const travel = (over / lineSpeed) * 1000;
            const total = lineRest * 2 + travel * 2;
            animation = inner.animate(
                [
                    { transform: 'translateY(0)', offset: 0 },
                    { transform: 'translateY(0)', offset: lineRest / total },
                    { transform: `translateY(${-over}px)`, offset: (lineRest + travel) / total },
                    {
                        transform: `translateY(${-over}px)`,
                        offset: (lineRest * 2 + travel) / total
                    },
                    { transform: 'translateY(0)', offset: 1 }
                ],
                { duration: total, iterations: Infinity, easing: 'ease-in-out' }
            );
        };
        run();
        const observer = new ResizeObserver(run);
        observer.observe(box);
        observer.observe(inner);
        return () => {
            observer.disconnect();
            animation?.cancel();
        };
    }, [text]);
    return (
        <div ref={boxRef} className={classNames('prompt-line', className)}>
            <div ref={innerRef}>{children}</div>
        </div>
    );
};

const DockBar = ({
    prompt,
    heading,
    waiting,
    selecting,
    options,
    optionCount,
    promptKey,
    targeting
}) => {
    const { t } = useTranslation();
    const waitingForServer = useWaitingForServer();
    const layerRef = useRef(null);
    const [spills, setSpills] = useState(false);
    const [retracted, setRetracted] = useState(false);

    useEffect(() => {
        setRetracted(false);
    }, [promptKey]);
    const drawnBackKey = spills && retracted;
    useLayoutEffect(() => {
        const layer = layerRef.current;
        if (!layer) {
            return;
        }
        const measure = () => {
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
            setSpills(layer.scrollHeight > dockRowRem * rem + 4);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(layer);
        return () => observer.disconnect();
    }, [promptKey]);

    const drawnBack = drawnBackKey;
    // Tapping the bar itself, not one of its options, draws spilled options back to one line
    const toggle = (event) => {
        if (
            spills &&
            !event.target.closest('button, a, input, select, textarea, [role="button"]')
        ) {
            setRetracted((current) => !current);
        }
    };

    return (
        <div className='prompt-dock' data-prompt-dock=''>
            <div
                data-prompt-bar='dock'
                className={classNames('prompt-bar dock', {
                    selecting,
                    spilled: spills && !drawnBack,
                    foldable: spills
                })}
                onClick={toggle}
            >
                <TrackOrLog feed={heading.feed}>
                    <PhaseTrack phase={heading.phase} />
                </TrackOrLog>
                <div className='prompt-dock-head-row'>
                    {targeting}
                    <div className='prompt-dock-head'>
                        <div className='prompt-title'>
                            {waitingForServer ? <WaitingChip inline /> : prompt.title}
                        </div>
                        <OneLine
                            className={classNames('prompt-text', { waiting })}
                            text={prompt.lines.join(' ')}
                        >
                            {/* Browser translation replaces bare text, and the old prompt then stays on screen */}
                            <span>{prompt.lines.join(' ')}</span>
                            {heading.selected}
                        </OneLine>
                    </div>
                </div>
                <div className={classNames('prompt-options', { 'drawn-back': drawnBack })}>
                    <div ref={layerRef} className='prompt-options-layer' aria-hidden={drawnBack}>
                        {options}
                    </div>
                    {drawnBack && (
                        <div className='prompt-hint'>
                            {t('Tap to see the {{count}} options', { count: optionCount })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const PromptBar = ({
    mode,
    phase,
    promptTitle,
    promptText,
    buttons: serverButtons,
    controls,
    selecting,
    selectedCount = 0,
    spectating,
    cards,
    forcePassAvailable,
    onForcePass,
    onButtonClick,
    onMouseOver,
    onMouseOut,
    showLog = true,
    children
}) => {
    useRenderCount('PromptBar');
    const { t } = useTranslation();
    const messages = useSelector((state) => state.lobby.currentGame?.messages);
    const feed = useLogFeed(messages, { enabled: showLog });
    const prompt = usePromptActions({
        buttons: serverButtons,
        controls,
        promptTitle,
        promptText: spectating ? t('Spectating') : promptText,
        forcePassAvailable,
        onButtonClick
    });
    const { buttons, houseChoice, lookups, targeting } = prompt;
    const panel = mode === 'panel';
    const houseButtons = houseChoice ? buttons.filter((button) => button.house) : [];
    const chips = houseChoice
        ? buttons.filter((button) => !houseButtons.includes(button))
        : buttons;
    const waiting =
        !spectating && !selecting && chips.length === 0 && !houseChoice && lookups.length === 0;

    const [moreOpen, setMoreOpen] = useState(false);
    const promptKey = `${prompt.lines.join('|')}|${buttons.map((button) => button.uuid).join(',')}`;
    // Lookups need a text box, which only the panel has room for
    const lookupsInMore = mode === 'column' && lookups.length > 0;
    useEffect(() => {
        setMoreOpen(lookupsInMore);
    }, [promptKey, lookupsInMore]);

    const measureRef = useRef(null);
    const { shown, stacked } = useChipsShown(measureRef, chips.length, [
        promptKey,
        mode,
        chips.length
    ]);
    const overflow = !panel && shown < chips.length;

    const press = (button, event) => {
        setMoreOpen(false);
        prompt.press(button, event);
    };
    const chipProps = { onPress: press, onMouseOver, onMouseOut };

    const selectedBadge = selecting && selectedCount > 0 && (
        <span className='prompt-selected'>{t('{{count}} selected', { count: selectedCount })}</span>
    );
    const forcePass = forcePassAvailable && (
        <button
            type='button'
            className={classNames(gameActionClass(false), 'prompt-chip')}
            disabled={prompt.forcePassHeld}
            data-disabled={prompt.forcePassHeld || undefined}
            onClick={onForcePass}
        >
            {t('Force Pass Turn')}
        </button>
    );

    if (mode === 'dock') {
        return (
            <DockBar
                prompt={prompt}
                heading={{ phase, feed, selected: selectedBadge }}
                waiting={waiting}
                selecting={selecting}
                promptKey={promptKey}
                optionCount={
                    buttons.length +
                    lookups.length +
                    (forcePass ? 1 : 0) +
                    React.Children.toArray(children).length
                }
                targeting={
                    targeting && (
                        <PromptTargeting
                            control={targeting}
                            compact
                            onMouseOver={onMouseOver}
                            onMouseOut={onMouseOut}
                        />
                    )
                }
                options={
                    <>
                        {houseChoice && <HouseChips buttons={houseButtons} onPress={press} />}
                        {lookups.map((control, index) => (
                            <div key={control.uuid ?? index} className='prompt-lookup'>
                                <PromptLookup
                                    control={control}
                                    cards={cards}
                                    onSelected={(value) => prompt.pressControl(control, value)}
                                />
                            </div>
                        ))}
                        {(chips.length > 0 || forcePass || children) && (
                            <div className='prompt-chips'>
                                {chips.map((button, index) => (
                                    <Chip key={index} button={button} {...chipProps} />
                                ))}
                                {forcePass}
                                {children}
                            </div>
                        )}
                    </>
                }
            />
        );
    }

    const heading = (
        <>
            {prompt.title && <div className='prompt-title'>{prompt.title}</div>}
            <div className={classNames('prompt-text', { waiting })}>
                {prompt.lines.map((line, index) => (
                    <div key={index}>{line}</div>
                ))}
                {selectedBadge}
            </div>
        </>
    );

    return (
        <div data-prompt-bar={mode} className={classNames('prompt-bar', mode, { selecting })}>
            <TrackOrLog feed={feed}>
                <PhaseTrack phase={phase} />
            </TrackOrLog>
            <div className='prompt-body'>
                {targeting && (
                    <PromptTargeting
                        control={targeting}
                        compact={!panel}
                        onMouseOver={onMouseOver}
                        onMouseOut={onMouseOut}
                    />
                )}
                {heading}
                <WaitingChip />
                {houseChoice && <HouseChips buttons={houseButtons} onPress={press} />}
                {panel &&
                    lookups.map((control, index) => (
                        <PromptLookup
                            key={control.uuid ?? index}
                            control={control}
                            cards={cards}
                            onSelected={(value) => prompt.pressControl(control, value)}
                        />
                    ))}
                {chips.length > 0 && (
                    <div className='prompt-chips-wrap'>
                        <div ref={measureRef} aria-hidden className='prompt-chips measure'>
                            {chips.map((button, index) => (
                                <Chip key={index} button={button} {...chipProps} />
                            ))}
                        </div>
                        <div
                            className={classNames('prompt-chips', {
                                stacked: stacked || panel
                            })}
                        >
                            {chips.slice(0, panel ? chips.length : shown).map((button, index) => (
                                <Chip key={index} button={button} {...chipProps} />
                            ))}
                            {overflow && (
                                <button
                                    type='button'
                                    className={classNames(gameActionClass(true), 'prompt-chip')}
                                    onClick={() => setMoreOpen(true)}
                                >
                                    {t('More ({{count}})', { count: chips.length - shown })}
                                </button>
                            )}
                        </div>
                    </div>
                )}
                {lookupsInMore && !moreOpen && (
                    <button
                        type='button'
                        className={classNames(gameActionClass(false), 'prompt-chip')}
                        onClick={() => setMoreOpen(true)}
                    >
                        {t('Answer')}
                    </button>
                )}
                {forcePass}
                {children}
            </div>
            {moreOpen && (
                <MorePanel heading={heading} onClose={() => setMoreOpen(false)}>
                    {targeting && (
                        <PromptTargeting
                            control={targeting}
                            onMouseOver={onMouseOver}
                            onMouseOut={onMouseOut}
                        />
                    )}
                    {lookups.map((control, index) => (
                        <PromptLookup
                            key={control.uuid ?? index}
                            control={control}
                            cards={cards}
                            onSelected={(value) => {
                                setMoreOpen(false);
                                prompt.pressControl(control, value);
                            }}
                        />
                    ))}
                    {chips.map((button, index) => (
                        <Chip key={index} button={button} full {...chipProps} />
                    ))}
                </MorePanel>
            )}
        </div>
    );
};

export default PromptBar;
