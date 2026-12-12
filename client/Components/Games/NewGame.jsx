import { Button } from '@heroui/react';
import { Formik } from 'formik';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import * as yup from 'yup';

import { Constants } from '../../constants';
import { lobbyActions } from '../../redux/slices/lobbySlice';
import { lobbySendMessage } from '../../redux/socketActions';
import Field from '../Site/Field';
import Frame from '../Site/Frame';
import Group from '../Site/Group';
import Notice from '../Site/Notice';
import SettingSwitch from '../Site/SettingSwitch';
import GameFormats from './GameFormats';
import GameOptions from './GameOptions';
import GameTypes from './GameTypes';

const GameNameMaxLength = 64;
const AllowBotsKey = 'allowBotOpponents';
const RecentNamesKey = 'recentGameNames';
const RecentNamesCount = 5;

const recentNames = () => {
    try {
        const names = JSON.parse(localStorage.getItem(RecentNamesKey) || '[]');
        return Array.isArray(names) ? names.filter((name) => typeof name === 'string') : [];
    } catch {
        return [];
    }
};

const rememberName = (name, defaultName) => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === defaultName) {
        return;
    }
    try {
        localStorage.setItem(
            RecentNamesKey,
            JSON.stringify(
                [trimmed, ...recentNames().filter((other) => other !== trimmed)].slice(
                    0,
                    RecentNamesCount
                )
            )
        );
    } catch {
        // Remembering names is a nicety
    }
};

/**
 * @typedef NewGameProps
 * @property {boolean} [quickJoin] The new game is quick join
 * @property {any} [tournament] Whether or not we're operating under the tournament UI
 * @property {import("../../typedefs").GameType} [defaultGameType] The default game type to use
 * @property {number} [defaultTimeLimit] The default time limit to use
 * @property {boolean} [defaultPrivate] Whether or not the game defaults to private
 * @property {function(string): string} [getParticipantName] A function to get the participant name of a participant in a tournament
 * @property {any[]} [matches] A list of tournament matches
 * @property {function(boolean): void} [onClosed] A callback to be called when the window is closed
 */

/**
 * @param {NewGameProps} props
 */
const NewGame = ({
    quickJoin,
    tournament,
    defaultGameType,
    defaultPrivate,
    defaultTimeLimit,
    getParticipantName,
    matches,
    onClosed
}) => {
    const lobbySocket = useSelector((state) => state.lobby.socket);
    const currentGameId = useSelector((state) => state.lobby.currentGame?.id);
    const username = useSelector((state) => state.account.user?.username);
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const [recent] = useState(recentNames);
    const defaultName = `${username}'s game`;

    const schema = yup.object({
        name: yup
            .string()
            .required(t('You must specify a name for the game'))
            .max(
                GameNameMaxLength,
                t(`Game name must be less than ${GameNameMaxLength} characters`)
            ),
        password: yup.string().optional(),
        gameTimeLimit: yup
            .number()
            .min(10, t('Games must be at least 10 minutes long'))
            .max(120, t('Games must be less than 2 hours')),
        gameFormat: yup.string().required(),
        gameType: yup.string().required()
    });

    const initialValues = {
        name: quickJoin ? defaultName : (recent[0] ?? defaultName),
        password: '',
        requirePassword: false,
        allowBots: !quickJoin || localStorage.getItem(AllowBotsKey) !== 'false',
        allowSpectators: true,
        gameFormat: 'normal',
        gameType: defaultGameType || 'casual',
        useGameTimeLimit: !!defaultTimeLimit,
        gameTimeLimit: defaultTimeLimit || 45,
        gamePrivate: defaultPrivate,
        pv: true
    };

    if (!lobbySocket) {
        return (
            <Notice kind='warning' isBoxed>
                {t(
                    'The connection to the lobby has been lost, waiting for it to be restored. If this message persists, please refresh the page.'
                )}
            </Notice>
        );
    }

    const cancel = () => {
        dispatch(lobbyActions.cancelNewGame());
        onClosed?.(false);
    };

    return (
        <Frame title={quickJoin ? t('Quick Join') : t('New game')}>
            <Formik
                validationSchema={schema}
                onSubmit={(values) => {
                    const baseValues = {
                        ...values,
                        password: values.requirePassword ? values.password : ''
                    };
                    const expansions = Object.fromEntries(
                        Constants.SealedExpansions.map((expansion) => [
                            expansion.sealedKey,
                            values[expansion.sealedKey]
                        ])
                    );

                    if (tournament) {
                        for (const match of matches) {
                            dispatch(
                                lobbySendMessage('newgame', {
                                    ...baseValues,
                                    expansions,
                                    name: `${getParticipantName(
                                        match.player1_id
                                    )} vs ${getParticipantName(match.player2_id)}`,
                                    challonge: { matchId: match.id, tournamentId: tournament.id },
                                    tournament: true
                                })
                            );

                            onClosed(true);
                        }
                    } else {
                        if (quickJoin) {
                            localStorage.setItem(AllowBotsKey, String(values.allowBots));
                        } else {
                            rememberName(values.name, defaultName);
                        }

                        dispatch(
                            lobbySendMessage('newgame', {
                                ...baseValues,
                                expansions,
                                quickJoin
                            })
                        );
                    }
                }}
                initialValues={initialValues}
            >
                {(formProps) => (
                    <form
                        className='flex flex-col gap-7'
                        onSubmit={(event) => {
                            event.preventDefault();

                            if (
                                formProps.values.gameFormat === 'sealed' &&
                                !Constants.SealedExpansions.some(
                                    (expansion) => formProps.values[expansion.sealedKey]
                                )
                            ) {
                                formProps.setFieldError(
                                    'gameFormat',
                                    t('You must select at least one expansion')
                                );

                                return;
                            }

                            formProps.handleSubmit(event);
                        }}
                    >
                        {quickJoin && (
                            <p className='text-sm text-ink-dim'>
                                {t(
                                    "Choose a game mode and type. We'll match you to an open game or create one with default options."
                                )}
                            </p>
                        )}
                        {!quickJoin && !tournament && (
                            <div className='flex max-w-xl flex-col gap-2'>
                                <Field
                                    label={t('Name')}
                                    className='max-w-xl'
                                    maxLength={GameNameMaxLength}
                                    endContent={
                                        <span className='text-xs tabular-nums text-ink-faint'>
                                            {GameNameMaxLength - formProps.values.name.length}
                                        </span>
                                    }
                                    {...formProps.getFieldProps('name')}
                                    isInvalid={!!(formProps.touched.name && formProps.errors.name)}
                                    errorMessage={formProps.errors.name}
                                />
                                {recent.length > 0 && (
                                    <div className='flex flex-wrap items-center gap-1.5'>
                                        <span className='text-xs text-ink-faint'>
                                            {t('Recent')}
                                        </span>
                                        {[...recent, defaultName]
                                            .filter(
                                                (name, index, all) => all.indexOf(name) === index
                                            )
                                            .map((name) => (
                                                <button
                                                    key={name}
                                                    type='button'
                                                    aria-pressed={formProps.values.name === name}
                                                    onClick={() =>
                                                        formProps.setFieldValue('name', name)
                                                    }
                                                    className={classNames(
                                                        'max-w-full truncate rounded-full border px-3 py-0.5 text-sm transition-colors duration-150',
                                                        formProps.values.name === name
                                                            ? 'border-gold-line bg-action-wash text-ink'
                                                            : 'border-edge text-ink-faint hover:text-ink-dim'
                                                    )}
                                                >
                                                    {name}
                                                </button>
                                            ))}
                                    </div>
                                )}
                            </div>
                        )}
                        <GameFormats formProps={formProps} />
                        {!tournament && <GameTypes formProps={formProps} />}
                        {quickJoin && (
                            <SettingSwitch
                                label={t('Allow bot opponents')}
                                hint={t(
                                    'Games with people are always picked first. Turn this off to only be matched with people.'
                                )}
                                isSelected={formProps.values.allowBots}
                                onValueChange={(selected) =>
                                    formProps.setFieldValue('allowBots', selected)
                                }
                            />
                        )}
                        {!quickJoin && (
                            <Group title={t('Options')}>
                                <GameOptions
                                    formProps={formProps}
                                    gameLink={
                                        currentGameId
                                            ? `${window.location.protocol}//${window.location.host}/play?gameId=${currentGameId}`
                                            : undefined
                                    }
                                />
                            </Group>
                        )}
                        <div className='flex justify-end gap-2'>
                            <Button variant='tertiary' onPress={cancel}>
                                {t('Cancel')}
                            </Button>
                            <Button variant='primary' type='submit'>
                                {quickJoin ? t('Find game') : t('Start')}
                            </Button>
                        </div>
                    </form>
                )}
            </Formik>
        </Frame>
    );
};

NewGame.displayName = 'NewGame';
export default NewGame;
