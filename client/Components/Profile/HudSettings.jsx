import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { Button, Slider } from '@heroui/react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import { Constants } from '../../constants';
import { hudRanges } from '../../hud';
import { useBrowserReducedMotion } from '../../motion';
import { card, classifyLayout, computeScales } from '../GameBoard/Adaptive/adaptiveScale';
import Icon from '../Icon';
import Group from '../Site/Group';
import SettingSwitch from '../Site/SettingSwitch';
import TurnTrack from '../Site/TurnTrack';
import SettingReveal from './SettingReveal';

const previewIds = ['troll', 'dust-pixie', 'punch'];
const step = 0.05;
const percent = (scale) => `${Math.round(scale * 100)}%`;

const useScreen = () => {
    const measure = () => ({ width: window.innerWidth, height: window.innerHeight });
    const [screen, setScreen] = useState(measure);
    useEffect(() => {
        const update = () => setScreen(measure());
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);
    return screen;
};

// Roughly the room the board's cards get on this screen: the navbar, both player bars, the prompt and the chat
const boardScales = (hud, { width, height }) => {
    const mode = classifyLayout({ width, height });
    const ui = hud.interface;
    const chrome = {
        wide: { across: 320 * ui, down: 48 + 80 * ui },
        short: { across: 240 * ui, down: 72 * ui },
        narrow: { across: 0, down: 80 * ui + 130 * ui }
    }[mode];
    return computeScales({
        mode,
        width: width - chrome.across,
        height: height - chrome.down,
        widestRow: 6,
        cardScale: hud.cards
    });
};

const WontFit = ({ show }) => {
    const { t } = useTranslation();
    return (
        <SettingReveal show={show}>
            <div
                role='status'
                className='flex items-center gap-2 rounded-sm border border-warning/40 px-3 py-1.5 text-sm text-warning'
            >
                <Icon icon={faTriangleExclamation} className='shrink-0' />
                <span>
                    {t(
                        'The cards in play may not fit the height of this screen, so the board would scroll. Lower this size to avoid it.'
                    )}
                </span>
            </div>
        </SettingReveal>
    );
};

const SizeSlider = ({ kind, label, description, value, onChange, wontFit, preview }) => {
    const { t } = useTranslation();
    const { min, max } = hudRanges[kind];
    const [draft, setDraft] = useState(null);
    const shown = draft ?? value;
    const scaleOf = (next) => (Array.isArray(next) ? next[0] : next);
    const commit = (scale) => {
        setDraft(null);
        onChange(Math.round(scale * 100) / 100);
    };

    return (
        <div className='flex min-w-0 flex-col gap-2'>
            <WontFit show={!!wontFit?.(shown)} />
            <div className='flex items-start justify-between gap-2'>
                <div className='flex flex-col'>
                    <span className='text-base text-ink'>{label}</span>
                    <span className='text-sm text-ink-faint'>{description}</span>
                </div>
                <div className='flex shrink-0 items-center gap-1'>
                    <span className='text-sm tabular-nums text-ink-dim'>{percent(shown)}</span>
                    <Button
                        size='sm'
                        variant='ghost'
                        isDisabled={shown === 1}
                        onPress={() => commit(1)}
                    >
                        {t('Reset')}
                    </Button>
                </div>
            </div>
            <Slider
                aria-label={label}
                step={step}
                minValue={min}
                maxValue={max}
                value={Math.min(max, Math.max(min, shown))}
                onChange={(next) => setDraft(scaleOf(next))}
                onChangeEnd={(next) => commit(scaleOf(next))}
            >
                <Slider.Track>
                    <Slider.Fill />
                    <Slider.Thumb />
                </Slider.Track>
            </Slider>
            <div
                aria-hidden
                className='pointer-events-none flex max-h-72 min-h-36 items-center justify-center-safe overflow-hidden rounded-sm bg-well p-3'
            >
                {preview(shown)}
            </div>
        </div>
    );
};

const CardPreview = ({ fit }) => {
    const cards = useSelector((state) => state.cards.cards);
    const images = previewIds
        .map((id) => cards?.[id]?.image)
        .map((image) =>
            image ? `/img/cards/${image.replace(/\*/g, '_')}.png` : Constants.DefaultCard
        );
    return (
        <div className='flex items-end gap-1.5'>
            {images.map((src, index) => (
                <img
                    key={index}
                    src={src}
                    alt=''
                    className='shrink-0 rounded-[6%] object-cover shadow-md'
                    style={{ width: card.width * fit, height: card.height * fit }}
                />
            ))}
        </div>
    );
};

const InterfacePreview = ({ scale }) => {
    const { t } = useTranslation();
    return (
        <div className='w-80 border-y border-gold-line bg-panel/90' style={{ zoom: scale }}>
            <div className='px-2 pt-1'>
                <TurnTrack phase='main' />
            </div>
            <div className='mx-auto mt-1 h-px w-4/5 bg-gold-hair' />
            <div className='flex flex-col items-center gap-1 px-2 py-2 text-center'>
                <div className='text-xs text-ink-dim'>{t('Play phase')}</div>
                <div className='text-sm font-medium text-ink'>
                    {t('Choose a card to play, discard or use')}
                </div>
                <span className='mt-1 rounded-sm border border-gold px-3 py-0.5 text-sm text-ink'>
                    {t('End Turn')}
                </span>
            </div>
        </div>
    );
};

const HudSettings = ({ value, onChange }) => {
    const { t } = useTranslation();
    const reducedMotion = useBrowserReducedMotion();
    const screen = useScreen();
    const update = (changes) => onChange({ ...value, ...changes });
    const scalesFor = (kind, scale) => boardScales({ ...value, [kind]: scale }, screen);

    return (
        <>
            <Group title={t('Game board')}>
                <SettingSwitch
                    label={t('Animate the game board')}
                    hint={
                        reducedMotion
                            ? t('Your device asks for reduced motion, so the board stays still.')
                            : t('Cards move between places instead of jumping.')
                    }
                    isSelected={value.animations && !reducedMotion}
                    isDisabled={reducedMotion}
                    onValueChange={(animations) => update({ animations })}
                />
                <SettingSwitch
                    label={t('Show the start and end of a game')}
                    hint={t(
                        'The players over the board as a game begins, and the result when it ends.'
                    )}
                    isSelected={value.overlays}
                    onValueChange={(overlays) => update({ overlays })}
                />
                <SettingSwitch
                    label={t('Keyboard shortcuts')}
                    hint={t('Press prompt buttons and open the chat from the keyboard.')}
                    isSelected={value.keyboardShortcuts}
                    onValueChange={(keyboardShortcuts) => update({ keyboardShortcuts })}
                />
            </Group>
            <Group
                title={t('Sizes')}
                description={t(
                    'The board is sized to fit your screen, and these scale that fit. The previews show this screen.'
                )}
            >
                <div className='grid gap-6'>
                    <SizeSlider
                        kind='cards'
                        label={t('Cards')}
                        description={t('Cards in play, in hand and on the piles.')}
                        value={value.cards}
                        onChange={(cards) => update({ cards })}
                        wontFit={(scale) => scalesFor('cards', scale).overflows}
                        preview={(scale) => <CardPreview fit={scalesFor('cards', scale).card} />}
                    />
                    <SizeSlider
                        kind='interface'
                        label={t('Interface')}
                        description={t('The prompt, player bars and chat.')}
                        value={value.interface}
                        onChange={(size) => update({ interface: size })}
                        wontFit={(scale) => scalesFor('interface', scale).overflows}
                        preview={(scale) => <InterfacePreview scale={scale} />}
                    />
                </div>
            </Group>
        </>
    );
};

export default HudSettings;
