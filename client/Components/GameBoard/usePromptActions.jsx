import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Constants } from '../../constants';
import { useHud } from '../../hud';
import AbilityTargeting from './AbilityTargeting';
import CardNameLookup from './CardNameLookup';
import {
    endsTurn,
    isDone,
    isPromptShortcutKey,
    isShortcutEvent,
    promptButtonIndex,
    shortcutLabels
} from './keyboardShortcuts';
import TraitNameLookup from './TraitNameLookup';

const pressDelay = 300;
const gameWonDelay = 1500;
const forcePassDelay = 5000;

export const lookupControls = ['card-name', 'trait-name'];

export const houseOf = (button) =>
    [button.icon, button.text, button.arg].find((value) => Constants.Houses.includes(value));

export const textOf = (value) => (value && typeof value === 'object' ? value.text : value);

// Server text names its source card in English; elsewhere the card's own locale name is put in
export const useLocalizedText = () => {
    const { t, i18n } = useTranslation();

    return useCallback(
        (source, text, values) => {
            if (text === null || text === undefined || text === '') {
                return '';
            }
            if (!isNaN(text)) {
                return text;
            }
            const locale = source?.locale?.[i18n.language];
            if (i18n.language === 'en' || !locale) {
                return t(text, values);
            }
            if (values?.card) {
                return t(text, { ...values, card: locale.name });
            }
            if (!values) {
                return t(text.split(source.name).join('{{card}}'), { card: locale.name });
            }
            return t(text, values);
        },
        [t, i18n.language]
    );
};

const isCancel = (button, text) => {
    const lower = text.trim().toLowerCase();
    return (
        lower === 'cancel' ||
        lower === 'cancel prompt' ||
        String(button.command || '')
            .toLowerCase()
            .includes('cancel') ||
        String(button.arg || '')
            .toLowerCase()
            .includes('cancel')
    );
};

const useHeldFor = (trigger, delay) => {
    const [held, setHeld] = useState(false);
    useEffect(() => {
        if (!trigger) {
            return;
        }
        setHeld(true);
        const timer = setTimeout(() => setHeld(false), delay);
        return () => {
            clearTimeout(timer);
            setHeld(false);
        };
    }, [trigger, delay]);
    return held;
};

export const usePromptActions = ({
    buttons,
    controls,
    promptTitle,
    promptText,
    forcePassAvailable,
    onButtonClick
}) => {
    const { t } = useTranslation();
    const localized = useLocalizedText();
    const { keyboardShortcuts } = useHud();
    const source = controls?.[0]?.source ?? null;
    const titleText = textOf(promptTitle);

    // A press just after the buttons change was meant for the ones that went away
    const shownAt = useRef(0);
    const buttonsKey = (buttons || []).map((button) => `${button.uuid}:${button.text}`).join('|');
    useEffect(() => {
        shownAt.current = Date.now();
    }, [buttonsKey]);

    const gameWonHeld = useHeldFor(titleText === 'Game Won', gameWonDelay);
    const forcePassHeld = useHeldFor(Boolean(forcePassAvailable), forcePassDelay);

    const press = useCallback(
        (button, event) => {
            if (Date.now() - shownAt.current < pressDelay || !onButtonClick) {
                return;
            }
            // A clicked button keeps focus, and Enter would then press the one that takes its place
            if (event?.pointerType !== 'keyboard') {
                event?.target?.blur?.();
            }
            onButtonClick(button.command, button.arg, button.uuid, button.method);
        },
        [onButtonClick]
    );

    const shownButtons = (buttons || []).map((button) => {
        const text = String(localized(button.card, button.text, button.values) ?? '');
        let tooltip;
        if (button.tooltip && typeof button.tooltip === 'object') {
            tooltip = localized(
                { name: button.tooltip.values?.card, locale: button.tooltip.locale },
                button.tooltip.text,
                { ...button.tooltip.values, title: t(button.tooltip.values?.title) }
            );
        } else if (button.tooltip) {
            tooltip = localized(button.card, button.tooltip, button.values);
        }
        return {
            ...button,
            house: houseOf(button),
            text,
            tooltip: tooltip && tooltip !== text ? tooltip : undefined,
            cancel: isCancel(button, text),
            endsTurn: endsTurn(button),
            done: isDone(button),
            disabled: button.disabled || gameWonHeld
        };
    });
    if (keyboardShortcuts) {
        shortcutLabels(shownButtons).forEach((shortcut, index) => {
            shownButtons[index].shortcut = shortcut;
        });
    }

    const latest = useRef();
    latest.current = { buttons: shownButtons, press };
    useEffect(() => {
        if (!keyboardShortcuts) {
            return;
        }
        const onKeyDown = (event) => {
            const { buttons: current, press: pressButton } = latest.current;
            if (current.length === 0 || !isPromptShortcutKey(event) || !isShortcutEvent(event)) {
                return;
            }
            event.preventDefault();
            const button = current[promptButtonIndex(event, current)];
            if (button && !button.disabled) {
                pressButton(button);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [keyboardShortcuts]);

    const promptValues = typeof promptText === 'object' ? promptText?.values : undefined;
    const lines = String(textOf(promptText) || '')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => localized(source, line, promptValues));

    return {
        title: titleText
            ? localized(
                  source,
                  titleText,
                  typeof promptTitle === 'object' ? promptTitle.values : undefined
              )
            : '',
        lines,
        buttons: shownButtons,
        // The turn's house is chosen from buttons with house icons, an ability's with a house-select control
        houseChoice:
            controls?.some((control) => control.type === 'house-select') ||
            (shownButtons.some((button) => button.house) &&
                shownButtons.every((button) => button.cancel || button.house)),
        lookups: (controls || []).filter((control) => lookupControls.includes(control.type)),
        // Framework effects (forging, bonus icons) have no card to show
        targeting: (controls || []).find(
            (control) =>
                control.type === 'targeting' &&
                (control.source?.image || control.targets?.length > 0)
        ),
        forcePassHeld,
        press,
        pressControl: (control, value) =>
            onButtonClick?.(control.command, value, control.uuid, control.method)
    };
};

export const PromptLookup = ({ control, cards, onSelected }) => {
    const { t } = useTranslation();
    if (!cards) {
        return <div className='px-2 py-1 text-xs italic text-ink-dim'>{t('Loading cards…')}</div>;
    }
    return control.type === 'card-name' ? (
        <CardNameLookup cards={cards} onCardSelected={onSelected} />
    ) : (
        <TraitNameLookup cards={cards} onValueSelected={onSelected} />
    );
};

export const PromptTargeting = ({ control, compact, onMouseOver, onMouseOut }) => (
    <AbilityTargeting
        compact={compact}
        source={control.source}
        targets={control.targets}
        onMouseOver={onMouseOver}
        onMouseOut={onMouseOut}
    />
);
