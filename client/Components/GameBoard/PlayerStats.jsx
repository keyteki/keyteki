import {
    faCogs,
    faComment,
    faCopy,
    faEye,
    faEyeSlash,
    faMinus,
    faPlus,
    faWrench
} from '@fortawesome/free-solid-svg-icons';
import { toast } from '@heroui/react';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { gameSendMessage } from '../../redux/socketActions';
import Icon from '../Icon';

import { Constants } from '../../constants';
import Avatar from '../Site/Avatar';

import { boardZoom } from './boardZoom';
import GameMenu from './Adaptive/GameMenu';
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

const PlayerStats = ({
    activeHouse,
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

    const getStatValueOrDefault = (stat) => {
        if (!stats) {
            return 0;
        }

        return stats[stat] || 0;
    };

    const getHouse = (house) => {
        let houseTitle = t(house);
        return houseTitle[0].toUpperCase() + houseTitle.slice(1);
    };

    const getButton = (stat, name, statToSet = stat) => {
        return (
            <div className='state' title={t(name)}>
                {showControls ? (
                    <a
                        href='#'
                        className='btn-stat btn-stat--minus'
                        onClick={() => {
                            dispatch(gameSendMessage('changeStat', statToSet, -1));
                        }}
                    >
                        <Icon icon={faMinus} title='-' />
                    </a>
                ) : null}
                <StatValue
                    id={`${user?.username}:${stat}`}
                    value={getStatValueOrDefault(stat)}
                    showsChange
                />{' '}
                <div className={`stat-image ${stat}`} />
                {showControls ? (
                    <a
                        href='#'
                        className='btn-stat btn-stat--plus'
                        onClick={() => {
                            dispatch(gameSendMessage('changeStat', statToSet, 1));
                        }}
                    >
                        <Icon icon={faPlus} title='+' />
                    </a>
                ) : null}
            </div>
        );
    };

    const getKeyCost = () => {
        return (
            <div className='state' title={t('Current Key Cost')}>
                <StatValue
                    id={`${user?.username}:keyCost`}
                    value={getStatValueOrDefault('keyCost')}
                />
                <div className='stat-image keyCost' />
            </div>
        );
    };

    const getHouses = () => {
        if (deck.uuid) {
            return (
                <div className='state'>
                    {houses.map((house) => (
                        <img
                            key={house}
                            onClick={() => {
                                if (showControls) {
                                    dispatch(gameSendMessage('changeActiveHouse', house));
                                }
                            }}
                            className={`block h-auto max-w-full ${
                                activeHouse === house ? 'active' : 'inactive'
                            }-house`}
                            src={Constants.IdBackHousePaths[house]}
                            title={getHouse(house)}
                        />
                    ))}
                </div>
            );
        }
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

    let playerAvatar = (
        <div className='state player-identity'>
            <div
                className={`pr-1 player-info ${activePlayer ? 'active-player' : 'inactive-player'}`}
            >
                <Avatar imgPath={user?.avatar} />
                <span className='player-name'>{user?.username || t('Noone')}</span>
            </div>
        </div>
    );

    let statsClass = classNames('panel player-stats', boardZoom);

    return (
        <div className={statsClass} data-flip-owner={user?.username}>
            <div className='state'>
                {playerAvatar}
                <Keys keys={stats.keys} manualMode={manualMode} />
                {getButton('amber', t('Amber'))}
                {getButton('chains', t('Chains'))}
                {getKeyCost()}

                {houses ? getHouses() : null}
                <IdentityCard
                    deck={deck}
                    showDeckName={showDeckName}
                    onMouseOut={onMouseOut}
                    onMouseOver={onMouseOver}
                />
            </div>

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
