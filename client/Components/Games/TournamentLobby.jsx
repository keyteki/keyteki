import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Button, Table, toast } from '@heroui/react';
import { faRotate } from '@fortawesome/free-solid-svg-icons';

import {
    useAttachMatchLinkMutation,
    useGetFullTournamentMutation,
    useGetMatchesMutation,
    useGetTournamentsQuery
} from '../../redux/api';
import Icon from '../Icon';
import Page from '../Site/Page';
import Frame from '../Site/Frame';
import Group from '../Site/Group';
import Notice from '../Site/Notice';
import SelectField from '../Site/SelectField';
import PendingButton from '../Site/PendingButton';
import LoadingSpinner from '../Site/LoadingSpinner';
import NewGame from './NewGame';

const stateError = (state) => (state.isError ? state.error?.data?.message : undefined);

const TournamentLobby = () => {
    const tournaments = useSelector((state) => state.challonge.tournaments);
    const matches = useSelector((state) => state.challonge.matches);
    const message = useSelector((state) => state.challonge.message);
    const participants = useSelector((state) => state.challonge.participants);
    const success = useSelector((state) => state.challonge.success);
    const games = useSelector((state) => state.lobby.games);
    const navigate = useNavigate();
    const [tournament, setTournament] = useState();
    const [matchesToCreate, setMatchesToCreate] = useState();
    const { t } = useTranslation();
    const { isLoading: tournamentsLoading, refetch: refetchTournaments } = useGetTournamentsQuery();
    const [fetchFullTournament, fullTournamentState] = useGetFullTournamentMutation();
    const [fetchMatches, matchState] = useGetMatchesMutation();
    const [attachMatchLink, attachmentState] = useAttachMatchLinkMutation();

    useEffect(() => {
        if (matches?.length > 0) {
            const tournament = tournaments.find((x) => x.id === matches[0].tournament_id);
            setTournament(tournament);
        }

        if (message) {
            if (success) {
                toast.success(t(message));
            } else {
                toast.danger(t(message));
            }
        }
    }, [tournaments, matches, message, success, t]);

    const getParticipantName = (id) => {
        if (!participants) {
            return id;
        }

        const participant = participants.find((participant) => participant.id === id);
        return participant ? participant.name : 'Unknown';
    };

    const createGames = (matchId) => {
        setMatchesToCreate(
            matchId === 'all'
                ? matchesWithNoGames
                : matchesWithNoGames.filter((match) => match.id === matchId)
        );
    };

    const copyLink = async (game) => {
        try {
            await navigator.clipboard.writeText(getMatchLink(game));
            toast.success(t('Game link copied'));
        } catch {
            toast.danger(t('Unable to copy game link'));
        }
    };

    const getMatchLink = (game) => {
        if (game) {
            return `${window.location.protocol}//${window.location.host}/play?gameId=${game.id}`;
        }
    };

    const sendAttachment = () => {
        const matchData = tournamentGames.map((game) => {
            return {
                attachment: getMatchLink(game),
                matchId: game.challonge.matchId,
                tournamentId: game.challonge.tournamentId
            };
        });

        attachMatchLink(matchData);
    };

    const openMatches = matches?.filter((match) => match.state === 'open') || [];

    const tournamentGames = games.filter(
        (game) => game.challonge && game.challonge.tournamentId === tournament?.id
    );

    const matchesWithNoGames = openMatches.filter(
        (match) => !tournamentGames.map((game) => game.challonge.matchId).includes(match.id)
    );

    const matchesWithGames = openMatches.filter((match) =>
        tournamentGames.map((game) => game.challonge.matchId).includes(match.id)
    );

    const errors = [fullTournamentState, matchState, attachmentState]
        .map(stateError)
        .filter(Boolean);

    if (matchesToCreate?.length > 0) {
        return (
            <Page>
                <NewGame
                    onClosed={() => setMatchesToCreate([])}
                    defaultGameType='competitive'
                    defaultPrivate
                    defaultTimeLimit={45}
                    getParticipantName={getParticipantName}
                    matches={matchesToCreate}
                    tournament={tournament}
                />
            </Page>
        );
    }

    return (
        <Page>
            <Frame
                title={t('Tournament Organizer Panel')}
                description={t('Create the games for a Challonge tournament round.')}
            >
                {errors.map((error) => (
                    <Notice key={error} kind='error'>
                        {error}
                    </Notice>
                ))}
                <div className='flex flex-wrap items-end gap-2'>
                    <SelectField
                        label={t('Tournament')}
                        className='min-w-0 flex-[1_1_18rem]'
                        placeholder={t('Choose a tournament')}
                        value={tournament?.id != null ? String(tournament.id) : null}
                        isDisabled={tournamentsLoading}
                        onChange={(value) => {
                            const nextTournament = tournaments?.find(
                                (item) => String(item.id) === String(value)
                            );

                            if (nextTournament) {
                                fetchFullTournament(String(nextTournament.id));
                                setTournament(nextTournament);
                            }
                        }}
                        items={(tournaments || []).map((item) => ({
                            id: String(item.id),
                            label: `${item.name} (${item.state})`
                        }))}
                    />
                    <PendingButton
                        variant='tertiary'
                        isPending={tournamentsLoading}
                        onPress={() => refetchTournaments()}
                    >
                        <Icon icon={faRotate} />
                        {t('Refresh Tournaments')}
                    </PendingButton>
                </div>
                {fullTournamentState.isLoading ? (
                    <LoadingSpinner />
                ) : (
                    tournament && (
                        <Group
                            title={
                                openMatches[0]
                                    ? t('Round {{turn}}', { turn: openMatches[0].turn })
                                    : t('Matches')
                            }
                            badge={
                                <PendingButton
                                    size='sm'
                                    variant='tertiary'
                                    isPending={matchState.isLoading}
                                    onPress={() => fetchMatches(tournament.id)}
                                >
                                    <Icon icon={faRotate} />
                                    {t('Refresh Matches')}
                                </PendingButton>
                            }
                        >
                            <Table variant='secondary'>
                                <Table.ScrollContainer>
                                    <Table.Content aria-label={t('Matches')}>
                                        <Table.Header>
                                            <Table.Column className='w-16'>
                                                {t('Table')}
                                            </Table.Column>
                                            <Table.Column isRowHeader>{t('Players')}</Table.Column>
                                            <Table.Column>{t('Status')}</Table.Column>
                                            <Table.Column>
                                                <span className='sr-only'>{t('Actions')}</span>
                                            </Table.Column>
                                        </Table.Header>
                                        <Table.Body
                                            renderEmptyState={() => (
                                                <p className='py-6 text-center text-sm text-ink-dim'>
                                                    {t('There are no open matches.')}
                                                </p>
                                            )}
                                        >
                                            {openMatches.map((match, index) => {
                                                const game = tournamentGames.find(
                                                    (item) => item.challonge?.matchId === match.id
                                                );

                                                return (
                                                    <Table.Row key={match.id} id={match.id}>
                                                        <Table.Cell className='tabular-nums text-ink-dim'>
                                                            {index + 1}
                                                        </Table.Cell>
                                                        <Table.Cell className='text-ink'>
                                                            {getParticipantName(match.player1_id)}
                                                            <span className='text-ink-faint'>
                                                                {' '}
                                                                {t('vs')}{' '}
                                                            </span>
                                                            {getParticipantName(match.player2_id)}
                                                        </Table.Cell>
                                                        <Table.Cell className='text-ink-dim'>
                                                            {!game
                                                                ? t('No game')
                                                                : game.started
                                                                  ? t('In progress')
                                                                  : t('Waiting')}
                                                        </Table.Cell>
                                                        <Table.Cell>
                                                            <div className='flex justify-end'>
                                                                {!game ? (
                                                                    <Button
                                                                        size='sm'
                                                                        variant='primary'
                                                                        onPress={() =>
                                                                            createGames(match.id)
                                                                        }
                                                                    >
                                                                        {t('Create Game')}
                                                                    </Button>
                                                                ) : game.started ? (
                                                                    <Button
                                                                        size='sm'
                                                                        variant='tertiary'
                                                                        onPress={() =>
                                                                            navigate(
                                                                                `/play?gameId=${game.id}`
                                                                            )
                                                                        }
                                                                    >
                                                                        {t('Watch')}
                                                                    </Button>
                                                                ) : (
                                                                    <Button
                                                                        size='sm'
                                                                        variant='tertiary'
                                                                        onPress={() =>
                                                                            copyLink(game)
                                                                        }
                                                                    >
                                                                        {t('Copy link')}
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </Table.Cell>
                                                    </Table.Row>
                                                );
                                            })}
                                        </Table.Body>
                                    </Table.Content>
                                </Table.ScrollContainer>
                            </Table>
                            <div className='mt-4 flex flex-wrap justify-end gap-2'>
                                <PendingButton
                                    variant='tertiary'
                                    isDisabled={
                                        matchesWithGames.length <= 0 || attachmentState.isLoading
                                    }
                                    isPending={attachmentState.isLoading}
                                    onPress={sendAttachment}
                                >
                                    {t('Send Attachments')}
                                </PendingButton>
                                <Button
                                    variant='primary'
                                    isDisabled={matchesWithNoGames.length <= 0}
                                    onPress={() => createGames('all')}
                                >
                                    {t('Create All Games')}
                                </Button>
                            </div>
                        </Group>
                    )
                )}
            </Frame>
        </Page>
    );
};

export default TournamentLobby;
