import React, { useCallback, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import moment from 'moment';
import { toast } from '@heroui/react';
import { faLock } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import Tag from '../Site/Tag';
import BotTag, { isBot } from '../Site/BotTag';
import UserAvatar from '../Site/UserAvatar';
import PendingButton from '../Site/PendingButton';
import GameActionButton from '../Site/GameActionButton';
import { lobbyActions } from '../../redux/slices/lobbySlice';

const pendingTimeout = 15000;

export const gameTypeLabels = {
    beginner: 'Beginner',
    casual: 'Casual',
    competitive: 'Competitive'
};

export const gameFormatLabels = {
    normal: 'Normal',
    sealed: 'Sealed',
    reversal: 'Reversal',
    'adaptive-bo1': 'Adaptive (Bo1)',
    alliance: 'Alliance',
    unchained: 'Unchained'
};

const typeStyles = {
    beginner: { mark: 'bg-success', text: 'text-success' },
    casual: { mark: 'bg-warning', text: 'text-warning' },
    competitive: { mark: 'bg-danger', text: 'text-danger' }
};

export const GameTypeDiamond = ({ gameType, className }) => (
    <span
        aria-hidden
        className={classNames(
            'inline-block size-2 shrink-0 rotate-45',
            typeStyles[gameType]?.mark ?? 'bg-ink-faint',
            className
        )}
    />
);

const TypeAndFormat = ({ game }) => {
    const { t } = useTranslation();

    return (
        <span className='flex shrink-0 items-center gap-1.5 text-sm font-medium'>
            <span
                className={classNames(
                    'inline-flex items-center gap-1.5',
                    typeStyles[game.gameType]?.text
                )}
            >
                <GameTypeDiamond gameType={game.gameType} />
                {t(gameTypeLabels[game.gameType] ?? game.gameType)}
            </span>
            <span className='text-ink'>
                {t(gameFormatLabels[game.gameFormat] ?? game.gameFormat)}
            </span>
        </span>
    );
};

const gameAge = (createdAt, t) => {
    const minutes = Math.max(0, moment().diff(moment(createdAt), 'minutes'));
    if (minutes < 1) {
        return t('Just now');
    }

    return minutes < 60
        ? `${minutes}m`
        : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
};

const GameDetails = ({ game, isAdmin, showType = true, className }) => {
    const { t } = useTranslation();
    const flags = [
        game.needsPassword && (
            <Tag key='password' className='gap-1'>
                <Icon icon={faLock} className='text-[0.8em]' />
                {t('Password')}
            </Tag>
        ),
        game.useGameTimeLimit && <Tag key='time'>{t('Time limit')}</Tag>,
        game.showHand && <Tag key='hands'>{t('Shows hands')}</Tag>,
        !game.allowSpectators && <Tag key='spectators'>{t('No spectators')}</Tag>,
        game.started && game.spectators?.length > 0 && (
            <Tag key='watching'>{t('{{count}} watching', { count: game.spectators.length })}</Tag>
        ),
        isAdmin && game.gamePrivate && <Tag key='private'>{t('Private')}</Tag>,
        isAdmin && game.node && <Tag key='node'>{game.node}</Tag>
    ].filter(Boolean);

    if (!showType && flags.length === 0) {
        return null;
    }

    return (
        <div
            className={classNames(
                'flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-dim',
                className
            )}
        >
            {showType && <TypeAndFormat game={game} />}
            {flags}
        </div>
    );
};

const Player = ({ player, mirrored }) => (
    <span
        className={classNames('flex min-w-0 items-center gap-1.5', {
            'flex-row-reverse': mirrored
        })}
    >
        <UserAvatar username={player.name} avatar={player.avatar} size='sm' className='shrink-0' />
        <span className='truncate' title={player.name}>
            {player.name}
        </span>
        <BotTag role={player.role} />
    </span>
);

const OpenGame = ({
    game,
    canJoin,
    canWatch,
    isAdmin,
    pendingKind,
    isBusy,
    onJoin,
    onWatch,
    onRemove
}) => {
    const { t } = useTranslation();
    const players = Object.values(game.players || {});
    const isStarting = !canJoin && game.full;

    return (
        <article
            className={classNames(
                'flex flex-col gap-2 border px-4 py-3.5',
                isStarting ? 'border-gold-hair bg-well' : 'border-gold-line bg-gold/6'
            )}
        >
            <div className='flex items-start justify-between gap-3'>
                <h3 className='min-w-0 wrap-break-word pt-1 font-medium text-ink'>{game.name}</h3>
                <div className='flex shrink-0 items-center gap-1'>
                    {isAdmin && (
                        <PendingButton
                            size='sm'
                            variant='ghost'
                            className='text-danger'
                            isPending={pendingKind === 'Remove'}
                            isDisabled={isBusy && pendingKind !== 'Remove'}
                            onPress={onRemove}
                        >
                            {t('Remove')}
                        </PendingButton>
                    )}
                    {canJoin && (
                        <GameActionButton
                            size='sm'
                            isPending={pendingKind === 'Join'}
                            isDisabled={isBusy && pendingKind !== 'Join'}
                            onPress={onJoin}
                        >
                            {t('Join')}
                        </GameActionButton>
                    )}
                    {isStarting && canWatch && (
                        <GameActionButton
                            size='sm'
                            quiet
                            isPending={pendingKind === 'Watch'}
                            isDisabled={isBusy && pendingKind !== 'Watch'}
                            onPress={onWatch}
                        >
                            {t('Watch')}
                        </GameActionButton>
                    )}
                </div>
            </div>
            <GameDetails game={game} isAdmin={isAdmin} />
            <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-sm'>
                {players.map((player) => (
                    <Player key={player.name} player={player} />
                ))}
                {!game.full && <span className='italic text-ink-faint'>{t('Open seat')}</span>}
                {isStarting && <span className='text-ink-faint'>{t('Starting')}</span>}
                <span className='ms-auto text-xs tabular-nums text-ink-faint'>
                    {gameAge(game.createdAt, t)}
                </span>
            </div>
        </article>
    );
};

const GameInProgress = ({ game, canWatch, isAdmin, pendingKind, isBusy, onWatch, onRemove }) => {
    const { t } = useTranslation();
    const players = Object.values(game.players || {});

    return (
        <li className='grid grid-cols-1 items-center gap-y-1.5 border-b border-gold-hair py-2.5 lg:col-span-4 lg:grid-cols-subgrid lg:px-1'>
            <div className='grid min-w-0 grid-cols-2 items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1fr)] lg:gap-x-3'>
                {players.map((player, index) => (
                    <React.Fragment key={player.name}>
                        {index === 1 && (
                            <span className='hidden text-center font-display text-xs font-semibold text-ink-faint sm:block'>
                                {t('vs')}
                            </span>
                        )}
                        <span
                            className={classNames(
                                'min-w-0',
                                index === 0
                                    ? 'col-start-1 justify-self-end'
                                    : 'col-start-2 sm:col-start-3'
                            )}
                        >
                            <Player player={player} mirrored={index === 0} />
                        </span>
                    </React.Fragment>
                ))}
            </div>
            <div className='min-w-0'>
                <div className='flex min-w-0 flex-wrap items-center justify-center gap-x-2.5 lg:flex-nowrap lg:justify-start'>
                    <TypeAndFormat game={game} />
                    <span className='hidden h-3.5 w-px shrink-0 bg-gold-line sm:block' />
                    <span className='max-w-full truncate text-sm text-ink-dim'>{game.name}</span>
                </div>
                <GameDetails
                    game={game}
                    isAdmin={isAdmin}
                    showType={false}
                    className='mt-1 justify-center lg:justify-start'
                />
            </div>
            <span className='hidden text-xs tabular-nums text-ink-faint lg:block'>
                {gameAge(game.createdAt, t)}
            </span>
            <div className='flex items-center justify-center gap-1 lg:justify-end'>
                {isAdmin && (
                    <PendingButton
                        size='sm'
                        variant='ghost'
                        className='text-danger'
                        isPending={pendingKind === 'Remove'}
                        isDisabled={isBusy && pendingKind !== 'Remove'}
                        onPress={onRemove}
                    >
                        {t('Remove')}
                    </PendingButton>
                )}
                {canWatch && (
                    <GameActionButton
                        size='sm'
                        quiet
                        isPending={pendingKind === 'Watch'}
                        isDisabled={isBusy && pendingKind !== 'Watch'}
                        onPress={onWatch}
                    >
                        {t('Watch')}
                    </GameActionButton>
                )}
            </div>
        </li>
    );
};

const SectionHeading = ({ children, count }) => (
    <h3 className='flex items-baseline gap-2 font-display text-lg font-semibold text-gold'>
        {children}
        <span className='font-sans text-sm font-normal tabular-nums text-ink-faint'>{count}</span>
    </h3>
);

const GameList = ({ gameFilter = {}, games = [], onJoinOrWatchClick }) => {
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const connected = useSelector((state) => state.lobby.connected);
    const pendingAction = useSelector((state) => state.lobby.pendingAction);
    const socket = useSelector((state) => state.lobby.socket);
    const user = useSelector((state) => state.account.user);
    const isAdmin = !!user?.permissions?.canManageGames;

    useEffect(() => {
        if (!pendingAction) {
            return;
        }

        const timer = setTimeout(() => {
            dispatch(lobbyActions.pendingActionTimedOut());
            toast.danger(t('The server did not answer. Please try again.'));
        }, pendingTimeout);

        return () => clearTimeout(timer);
    }, [dispatch, pendingAction, t]);

    const send = useCallback(
        (kind, message, game) => {
            dispatch(lobbyActions.pendingActionStarted({ kind, gameId: game.id }));
            socket.emit(message, game.id);
        },
        [dispatch, socket]
    );

    const joinOrWatch = useCallback(
        (kind, game) => {
            if (!user) {
                toast.danger(
                    kind === 'Join'
                        ? t('Please login before trying to join a game')
                        : t('Please login before trying to watch a game')
                );
                return;
            }

            if (game.needsPassword && !isAdmin) {
                dispatch(lobbyActions.joinPasswordGame({ game, joinType: kind }));
                return;
            }

            send(kind, kind === 'Join' ? 'joingame' : 'watchgame', game);
            onJoinOrWatchClick?.();
        },
        [dispatch, isAdmin, onJoinOrWatchClick, send, t, user]
    );

    const { open, inProgress } = useMemo(() => {
        const visible = games.filter(
            (game) =>
                gameFilter[game.gameType] !== false &&
                gameFilter[game.gameFormat] !== false &&
                !(gameFilter.onlyShowNew && game.started) &&
                !(gameFilter.botGames === false && Object.values(game.players || {}).some(isBot)) &&
                (game.started || !game.gamePrivate || isAdmin)
        );
        const newestFirst = (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();

        return {
            open: visible
                .filter((game) => !game.started)
                .sort((a, b) => Number(a.full) - Number(b.full) || newestFirst(a, b)),
            inProgress: visible.filter((game) => game.started).sort(newestFirst)
        };
    }, [games, gameFilter, isAdmin]);

    if (open.length === 0 && inProgress.length === 0) {
        return (
            <p className='py-8 text-center text-sm text-ink-dim'>
                {t('There are no games matching the filters you have selected')}
            </p>
        );
    }

    const handlers = (game) => ({
        isAdmin,
        canWatch: !currentGame && (game.allowSpectators || isAdmin),
        pendingKind: pendingAction?.gameId === game.id ? pendingAction.kind : undefined,
        isBusy: !connected || !!pendingAction,
        onWatch: () => joinOrWatch('Watch', game),
        onRemove: () => send('Remove', 'removegame', game)
    });

    return (
        <div className='flex flex-col gap-7'>
            <section className='flex flex-col gap-3'>
                <SectionHeading count={open.length}>{t('Looking for players')}</SectionHeading>
                {open.length === 0 ? (
                    <p className='text-sm text-ink-dim'>
                        {t('No games are looking for players. Start one with New Game.')}
                    </p>
                ) : (
                    <div className='grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3'>
                        {open.map((game) => (
                            <OpenGame
                                key={game.id}
                                game={game}
                                canJoin={!currentGame && !game.started && !game.full}
                                onJoin={() => joinOrWatch('Join', game)}
                                {...handlers(game)}
                            />
                        ))}
                    </div>
                )}
            </section>
            {inProgress.length > 0 && (
                <section className='flex flex-col gap-2'>
                    <SectionHeading count={inProgress.length}>{t('Being played')}</SectionHeading>
                    <ul className='border-t border-gold-hair lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_4.5rem_max-content] lg:gap-x-4'>
                        {inProgress.map((game) => (
                            <GameInProgress key={game.id} game={game} {...handlers(game)} />
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
};

GameList.displayName = 'GameList';

export default GameList;
