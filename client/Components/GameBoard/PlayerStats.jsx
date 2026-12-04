import {
    faCogs,
    faComment,
    faCopy,
    faEye,
    faEyeSlash,
    faKeyboard,
    faMinus,
    faPlus,
    faWrench
} from '@fortawesome/free-solid-svg-icons';
import { Popover, toast } from '@heroui/react';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { gameSendMessage } from '../../redux/socketActions';
import Icon from '../Icon';

import { Constants } from '../../constants';
import UserAvatar from '../Site/UserAvatar';

import { boardZoom } from './boardZoom';
import GameMenu from './Adaptive/GameMenu';
import { useLayoutMode } from './Adaptive/useBoardLayout';
import IdentityCard from './IdentityCard';
import Keys from './Keys';
import { useCountMotion } from './useCountMotion';

const StatValue = ({ id, value, showsChange }) => {
    const { ref, shown } = useCountMotion(id, value, { countsUp: false, showsChange });

    return (
        <div ref={ref} className='stat-value'>
            {String(shown)
                .split('')
                .map((ch, i) => (
                    <span key={i} className='stat-digit'>
                        {ch}
                    </span>
                ))}
        </div>
    );
};

const StepButton = ({ label, icon, onPress }) => (
    <button
        type='button'
        title={label}
        aria-label={label}
        className='stat-step'
        onClick={(event) => {
            event.preventDefault();
            onPress();
        }}
    >
        <Icon icon={icon} />
    </button>
);

const PlayerStats = ({
    activeHouse,
    aside,
    activePlayer,
    deck,
    houses,
    manualMode,
    muteSpectators,
    numMessages,
    onManualModeClick,
    onMessagesClick,
    onMuteClick,
    onSettingsClick,
    onShortcutsClick,
    showControls,
    onMouseOut,
    onMouseOver,
    showDeckName,
    showManualMode,
    showMessages,
    stats,
    user
}) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const compact = useLayoutMode() !== 'wide';
    const edge = showMessages ? 'bottom' : 'top';
    const name = user?.username;

    const valueOf = (stat) => stats?.[stat] || 0;
    const change = (stat, by) => dispatch(gameSendMessage('changeStat', stat, by));

    const stat = (code, label, { changes = false, showsChange = true } = {}) => {
        const shown = (
            <>
                <StatValue id={`${name}:${code}`} value={valueOf(code)} showsChange={showsChange} />
                <div className={`stat-image ${code}`} />
            </>
        );
        const stepper = (
            <>
                <StepButton
                    label={t('Lower {{stat}}', { stat: label })}
                    icon={faMinus}
                    onPress={() => change(code, -1)}
                />
                {shown}
                <StepButton
                    label={t('Raise {{stat}}', { stat: label })}
                    icon={faPlus}
                    onPress={() => change(code, 1)}
                />
            </>
        );
        const steps = changes && showControls;
        return (
            <div
                className={classNames('bar-stat', { stepping: steps && !compact })}
                title={label}
                aria-label={`${label}: ${valueOf(code)}`}
                data-stat={code}
            >
                {steps && compact ? (
                    <Popover>
                        <Popover.Trigger className='bar-stat-trigger'>{shown}</Popover.Trigger>
                        <Popover.Content
                            placement={edge === 'top' ? 'bottom' : 'top'}
                            offset={6}
                            className='rounded-none border border-gold-line bg-panel/95'
                        >
                            <Popover.Dialog
                                aria-label={label}
                                className={classNames(boardZoom, 'bar-stat stepping px-3 py-2')}
                            >
                                {stepper}
                            </Popover.Dialog>
                        </Popover.Content>
                    </Popover>
                ) : steps ? (
                    stepper
                ) : (
                    shown
                )}
            </div>
        );
    };

    const houseOf = (house) => {
        const title = t(house);
        return title[0].toUpperCase() + title.slice(1);
    };

    const writeChatToClipboard = (event) => {
        event?.preventDefault();
        const messagePanel =
            document.querySelector('.chat-scroll .messages') || document.querySelector('.messages');
        if (!messagePanel) {
            toast.danger('Could not find game chat to copy.');
            return;
        }
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
            toast.danger('Clipboard access is unavailable in this browser.');
            return;
        }
        navigator.clipboard
            .writeText(messagePanel.innerText)
            .then(() => toast.success('Copied game chat to clipboard'))
            .catch((err) => toast.danger(`Could not copy game chat: ${err}`));
    };

    return (
        <div
            className={classNames('player-stats', boardZoom, { active: activePlayer })}
            data-flip-owner={name}
            data-stats-bar={name}
        >
            <div className='bar-stats'>
                <div
                    className='bar-player'
                    title={
                        activePlayer ? t('{{player}} is taking their turn', { player: name }) : name
                    }
                >
                    <span className='bar-avatar'>
                        <UserAvatar
                            username={name}
                            avatar={user?.avatar}
                            className='h-7 w-7 text-xs'
                        />
                    </span>
                    <span className='bar-name'>{name || t('Noone')}</span>
                </div>
                {stats && (
                    <>
                        <Keys keys={stats.keys} manualMode={manualMode} />
                        {stat('amber', t('Amber'), { changes: true })}
                        {stat('chains', t('Chains'), { changes: true })}
                        {stat('keyCost', t('Current Key Cost'), { showsChange: false })}
                    </>
                )}
                {deck?.uuid && houses && (
                    <div className='bar-houses'>
                        {houses.map((house) => {
                            const label = houseOf(house);
                            const image = (
                                <img
                                    src={Constants.IdBackHousePaths[house]}
                                    alt={label}
                                    className={activeHouse === house ? 'active' : undefined}
                                />
                            );
                            return showControls ? (
                                <button
                                    key={house}
                                    type='button'
                                    title={label}
                                    onClick={() =>
                                        dispatch(gameSendMessage('changeActiveHouse', house))
                                    }
                                >
                                    {image}
                                </button>
                            ) : (
                                <span key={house} title={label}>
                                    {image}
                                </span>
                            );
                        })}
                    </div>
                )}
                {deck && (
                    <IdentityCard
                        deck={deck}
                        showDeckName={showDeckName}
                        onMouseOut={onMouseOut}
                        onMouseOver={onMouseOver}
                    />
                )}
            </div>

            {aside}
            {showMessages && (
                <GameMenu
                    items={[
                        showManualMode && {
                            key: 'mute',
                            priority: 3,
                            icon: muteSpectators ? faEyeSlash : faEye,
                            label: t(muteSpectators ? 'Unmute spectators' : 'Mute spectators'),
                            run: onMuteClick
                        },
                        {
                            key: 'copy',
                            priority: 4,
                            icon: faCopy,
                            label: t('Copy the game log'),
                            run: writeChatToClipboard
                        },
                        showManualMode && {
                            key: 'manual',
                            priority: 2,
                            icon: faWrench,
                            label: t('Manual Mode'),
                            named: true,
                            className: classNames({ 'manual-mode-indicator': manualMode }),
                            menuClassName: classNames({ 'text-danger': manualMode }),
                            run: onManualModeClick
                        },
                        showManualMode && {
                            key: 'settings',
                            priority: 1,
                            icon: faCogs,
                            label: t('Settings'),
                            named: true,
                            run: onSettingsClick
                        },
                        onShortcutsClick && {
                            key: 'shortcuts',
                            priority: 6,
                            icon: faKeyboard,
                            label: t('Keyboard shortcuts'),
                            run: onShortcutsClick
                        }
                    ].filter(Boolean)}
                    after={
                        <div className='state'>
                            <a
                                href='#'
                                onClick={onMessagesClick}
                                className='pl-1'
                                title={t('Chat')}
                                aria-label={t('Chat')}
                            >
                                <Icon icon={faComment}></Icon>
                                {numMessages > 0 && (
                                    <span className='ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[color:var(--brand)] px-1 text-xs text-[color:var(--accent-foreground)]'>
                                        {numMessages}
                                    </span>
                                )}
                            </a>
                        </div>
                    }
                />
            )}
        </div>
    );
};

PlayerStats.displayName = 'PlayerStats';

export default PlayerStats;
