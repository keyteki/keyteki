// Must stay in step with the checks on "Reports" in the reports-and-chat-bans migration
const ReportSources = ['lobby', 'pendinggame', 'game', 'user'];
const ReportReasons = [
    'harassment',
    'hate',
    'sexual',
    'threats',
    'self-harm',
    'spam',
    'username',
    'other'
];
const ReportStatuses = ['open', 'actioned', 'dismissed'];
// Must stay in step with the check on "Warnings" in the warnings migration, and name terms.* keys in the client
const WarningTerms = ['harassment', 'hate', 'sexual', 'selfharm', 'spam', 'illegal', 'accounts'];

const MaxDetailsLength = 1000;
const MaxNoteLength = 1000;
const MaxWarningMessageLength = 500;
const MaxUsernameLength = 50;

const ReportErrors = {
    self: "You can't report yourself",
    unknownuser: "That player couldn't be found",
    limit: "You've sent a lot of reports today, try again tomorrow",
    duplicate: "You've already reported that, a moderator will look at it",
    notfound: "That message couldn't be found, it may be too old to report",
    failed: "The report couldn't be sent, try again later"
};

function parseReport(body) {
    if (!body || !ReportReasons.includes(body.reason)) {
        return { error: 'Choose a reason for the report' };
    }

    const details = typeof body.details === 'string' ? body.details.trim() : '';
    if (details.length > MaxDetailsLength) {
        return { error: `Details can be at most ${MaxDetailsLength} characters` };
    }
    if (body.source === 'user' && body.reason !== 'username' && !details) {
        return { error: 'Say what the player did, so a moderator can look into it' };
    }

    return { report: { reason: body.reason, details: details || null } };
}

function parseResolution(body) {
    if (!body || !ReportStatuses.includes(body.status)) {
        return { error: 'Unknown report status' };
    }

    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > MaxNoteLength) {
        return { error: `Notes can be at most ${MaxNoteLength} characters` };
    }

    return { resolution: { status: body.status, note: note || null } };
}

function parseWarning(body) {
    if (!body || !WarningTerms.includes(body.term)) {
        return { error: 'Choose the term that was broken' };
    }

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (message.length > MaxWarningMessageLength) {
        return { error: `Messages can be at most ${MaxWarningMessageLength} characters` };
    }

    const { resolution, error } = parseResolution({ status: 'actioned', note: body.note });
    if (error) {
        return { error };
    }

    return { warning: { term: body.term, message: message || null, note: resolution.note } };
}

/**
 * @param {'pendinggame' | 'game'} source
 * @param {{ id: string, name: string, gameChat: import('./game/gamechat') }} game
 */
function chatReportTarget(source, game, messageId, reporterName) {
    if (typeof messageId !== 'string') {
        return undefined;
    }

    const snapshot = game.gameChat.getReportSnapshot(messageId, reporterName);
    if (!snapshot) {
        return undefined;
    }

    return {
        source,
        reference: messageId,
        reportedUsername: snapshot.from,
        reportedUserId: snapshot.fromId,
        gameId: game.id,
        snapshot: { gameName: game.name, messages: snapshot.messages }
    };
}

const playerInGame = (game, username) =>
    game?.playersAndSpectators?.[username] ??
    game?.players?.[username] ??
    game?.spectators?.[username];

function userReportTarget(username, game, { includeChat = true } = {}) {
    if (typeof username !== 'string' || !username || username.length > MaxUsernameLength) {
        return undefined;
    }

    const player = playerInGame(game, username);
    const snapshot = { username, gameName: game?.name };
    if (player) {
        snapshot.role =
            game.spectators?.[username] || game.isSpectator?.(player) ? 'spectator' : 'player';
    }
    if (player && includeChat) {
        snapshot.messages = game.gameChat.getPlayerReportMessages(username);
    }

    return {
        source: 'user',
        reference: username.toLowerCase(),
        reportedUsername: username,
        reportedUserId: player?.user?.id,
        gameId: game?.id,
        snapshot
    };
}

function reportResult({ id, error }) {
    return id ? { success: true } : { success: false, message: ReportErrors[error] };
}

module.exports = {
    ReportSources,
    ReportReasons,
    ReportStatuses,
    WarningTerms,
    ReportErrors,
    parseReport,
    parseResolution,
    parseWarning,
    chatReportTarget,
    userReportTarget,
    reportResult
};
