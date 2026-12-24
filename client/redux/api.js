import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { TAG_TYPES } from './apiTags';
import { setAuthTokens, authActions } from './slices/authSlice';
import { lobbyAuthenticateRequested } from './socketActions';

const getRefreshTokenFromStorage = () => {
    if (typeof localStorage === 'undefined') {
        return undefined;
    }

    const storedToken = localStorage.getItem('refreshToken');
    if (!storedToken) {
        return undefined;
    }

    try {
        return JSON.parse(storedToken);
    } catch (_error) {
        return undefined;
    }
};

const isUnauthorizedError = (error = {}) => {
    const rawStatus = [error.status, error.originalStatus, error.data?.status]
        .filter((entry) => entry !== undefined && entry !== null)
        .find((entry) => String(entry) === '401');

    return Boolean(
        rawStatus ||
        error.status === 401 ||
        error.originalStatus === 401 ||
        error.data?.status === 401 ||
        error.message === 'Unauthorized' ||
        error.data?.message === 'Unauthorized'
    );
};

// Only the server turning the refresh token down signs out, not a restart, an outage or a rate limit
const isRejectedRefresh = (error) => error?.status === 200 && error.data?.success === false;

const NEWS_LIST_ID = 'LIST';
const DECKS_LIST_ID = 'LIST';
const BANLIST_ID = 'LIST';
const CHALLONGE_ID = 'LIST';
const SESSIONS_ID = 'LIST';
const BLOCKLIST_ID = 'LIST';
const GAMES_ID = 'LIST';

// Shared by getDecks and getAllianceSourceDecks
const decksQueryDefinition = {
    query: (options = {}) => {
        const sortFromState = Array.isArray(options.sorting) ? options.sorting[0] : undefined;
        const sort = options.sort || sortFromState?.id;
        const sortDir =
            options.sortDir || (sortFromState ? (sortFromState.desc ? 'desc' : 'asc') : undefined);
        const page = options.page || options.pageIndex;

        return {
            url: '/decks',
            params: {
                filter: options.filter ? JSON.stringify(options.filter) : undefined,
                page,
                pageSize: options.pageSize,
                sort,
                sortDir
            }
        };
    },
    transformResponse: (response) => ({
        ...response,
        // Postgres returns COUNT(*) as a string
        totalCount: Number(response?.numDecks) || 0
    }),
    providesTags: [{ type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }]
};

const getNewsTags = (result) => {
    const items = result?.news || [];
    return [
        { type: TAG_TYPES.NEWS, id: NEWS_LIST_ID },
        ...items.map((item) => ({ type: TAG_TYPES.NEWS, id: item.id }))
    ];
};

const baseQuery = fetchBaseQuery({
    baseUrl: '/api',
    prepareHeaders: (headers, { getState }) => {
        const token = getState()?.auth?.token;
        if (token) {
            headers.set('Authorization', `Bearer ${token}`);
        }
        return headers;
    },
    validateStatus: (response, result) => {
        if (response.status !== 200) {
            return false;
        }
        return !(result && result.success === false);
    }
});

const baseQueryWithReauth = async (args, api, extraOptions) => {
    let result = await baseQuery(args, api, extraOptions);
    if (result.error && isUnauthorizedError(result.error)) {
        const refreshToken = api.getState()?.auth?.refreshToken || getRefreshTokenFromStorage();
        if (!refreshToken) {
            return result;
        }

        if (args.url === '/account/token') {
            return result;
        }

        const refreshResult = await baseQuery(
            {
                url: '/account/token',
                method: 'POST',
                body: { token: refreshToken }
            },
            api,
            extraOptions
        );

        if (refreshResult.data?.success) {
            api.dispatch(
                setAuthTokens({
                    token: refreshResult.data.token,
                    refreshToken,
                    user: refreshResult.data.user
                })
            );
            api.dispatch(lobbyAuthenticateRequested());
            result = await baseQuery(args, api, extraOptions);
        } else if (isRejectedRefresh(refreshResult.error)) {
            // The login page says why, as this page is about to be left
            api.dispatch(authActions.clearAuthTokens());
            const currentPath = window.location?.pathname || '';
            if (
                currentPath !== '/login' &&
                currentPath !== '/register' &&
                currentPath !== '/forgot' &&
                currentPath !== '/reset-password' &&
                currentPath !== '/activate'
            ) {
                window.location.assign('/login?expired=1');
            }
        }
    }

    return result;
};

export const api = createApi({
    reducerPath: 'rtkApi',
    baseQuery: baseQueryWithReauth,
    tagTypes: Object.values(TAG_TYPES),
    endpoints: (builder) => ({
        getNews: builder.query({
            query: ({ limit } = {}) => ({
                url: '/news',
                params: limit ? { limit } : undefined
            }),
            providesTags: getNewsTags,
            serializeQueryArgs: ({ queryArgs }) => {
                const limit =
                    queryArgs && typeof queryArgs.limit === 'number' ? queryArgs.limit : undefined;
                return limit ? `news-limit-${limit}` : 'news';
            }
        }),
        addNews: builder.mutation({
            query: (text) => ({
                url: '/news',
                method: 'POST',
                body: { text }
            }),
            invalidatesTags: [{ type: TAG_TYPES.NEWS, id: NEWS_LIST_ID }]
        }),
        saveNews: builder.mutation({
            query: ({ id, text }) => ({
                url: `/news/${id}`,
                method: 'PUT',
                body: { text }
            }),
            invalidatesTags: (result, error, { id }) => [
                { type: TAG_TYPES.NEWS, id: NEWS_LIST_ID },
                { type: TAG_TYPES.NEWS, id }
            ]
        }),
        deleteNews: builder.mutation({
            query: (id) => ({
                url: `/news/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: (result, error, id) => [
                { type: TAG_TYPES.NEWS, id: NEWS_LIST_ID },
                { type: TAG_TYPES.NEWS, id }
            ]
        }),
        getBanners: builder.query({
            query: () => '/banners',
            providesTags: [TAG_TYPES.BANNERS]
        }),
        getAllBanners: builder.query({
            query: () => '/banners/all',
            providesTags: [TAG_TYPES.BANNERS]
        }),
        // Saving a banner can take two requests, so the editor refreshes the banners itself with
        // bannersChanged once both have finished
        addBanner: builder.mutation({
            query: (banner) => ({
                url: '/banners',
                method: 'POST',
                body: banner
            })
        }),
        saveBanner: builder.mutation({
            query: ({ id, banner }) => ({
                url: `/banners/${id}`,
                method: 'PUT',
                body: banner
            })
        }),
        deleteBanner: builder.mutation({
            query: (id) => ({
                url: `/banners/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: [TAG_TYPES.BANNERS]
        }),
        uploadBannerImage: builder.mutation({
            query: ({ id, image }) => ({
                url: `/banners/${id}/image`,
                method: 'PUT',
                body: image,
                headers: { 'content-type': image.type }
            })
        }),
        loginAccount: builder.mutation({
            query: ({ username, password }) => ({
                url: '/account/login',
                method: 'POST',
                body: { username, password }
            }),
            async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
                try {
                    const { data } = await queryFulfilled;
                    dispatch(
                        setAuthTokens({
                            token: data.token,
                            refreshToken: data.refreshToken,
                            user: data.user
                        })
                    );
                } catch {
                    // ignore
                }
            }
        }),
        registerAccount: builder.mutation({
            query: ({ username, password, email }) => ({
                url: '/account/register',
                method: 'POST',
                body: { username, password, email }
            })
        }),
        logoutAccount: builder.mutation({
            query: ({ tokenId }) => ({
                url: '/account/logout',
                method: 'POST',
                body: { tokenId }
            }),
            async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
                try {
                    await queryFulfilled;
                } finally {
                    dispatch(authActions.clearAuthTokens());
                }
            }
        }),
        forgotPassword: builder.mutation({
            query: ({ username, captcha }) => ({
                url: '/account/password-reset',
                method: 'POST',
                body: { username, captcha }
            })
        }),
        resetPassword: builder.mutation({
            query: ({ id, token, newPassword }) => ({
                url: '/account/password-reset-finish',
                method: 'POST',
                body: { id, token, newPassword }
            })
        }),
        activateAccount: builder.mutation({
            query: ({ id, token }) => ({
                url: '/account/activate',
                method: 'POST',
                body: { id, token }
            })
        }),
        acceptTerms: builder.mutation({
            query: () => ({
                url: '/account/terms',
                method: 'POST'
            })
        }),
        verifyAuthentication: builder.mutation({
            query: () => ({
                url: '/account/checkauth',
                method: 'POST'
            })
        }),
        linkPatreon: builder.mutation({
            query: (code) => ({
                url: '/account/linkPatreon',
                method: 'POST',
                body: { code }
            })
        }),
        getPatreonConfig: builder.query({
            query: () => '/account/patreon-config'
        }),
        unlinkPatreon: builder.mutation({
            query: () => ({
                url: '/account/unlinkPatreon',
                method: 'POST'
            })
        }),
        getCards: builder.query({
            query: () => '/cards',
            providesTags: [{ type: TAG_TYPES.CARDS, id: 'LIST' }]
        }),
        getFactions: builder.query({
            query: () => '/factions',
            providesTags: [{ type: TAG_TYPES.FACTIONS, id: 'LIST' }]
        }),
        getDecks: builder.query(decksQueryDefinition),
        // Same request as getDecks, but cardsSlice doesn't listen to it, so the alliance builder's
        // filtered pages don't replace the deck list the Decks page shows
        getAllianceSourceDecks: builder.query(decksQueryDefinition),
        getDeck: builder.query({
            query: (deckId) => `/decks/${deckId}`,
            providesTags: (result, error, deckId) => [{ type: TAG_TYPES.DECKS, id: deckId }]
        }),
        deleteDeck: builder.mutation({
            query: (deckId) => ({
                url: `/decks/${deckId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECK_TAGS, id: DECKS_LIST_ID }
            ]
        }),
        deleteDecks: builder.mutation({
            query: (deckIds) => ({
                url: '/decks/bulk-delete',
                method: 'POST',
                body: { deckIds }
            }),
            invalidatesTags: [
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECK_TAGS, id: DECKS_LIST_ID }
            ]
        }),
        saveDeck: builder.mutation({
            query: ({ uuid }) => ({
                url: '/decks/',
                method: 'POST',
                body: { uuid }
            }),
            invalidatesTags: [{ type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }]
        }),
        saveAllianceDeck: builder.mutation({
            query: (deck) => ({
                url: '/decks/alliance',
                method: 'POST',
                body: deck
            }),
            invalidatesTags: [{ type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }]
        }),
        getDeckTags: builder.query({
            query: () => '/tags',
            providesTags: [{ type: TAG_TYPES.DECK_TAGS, id: DECKS_LIST_ID }]
        }),
        addDeckTag: builder.mutation({
            query: ({ deckId, name }) => ({
                url: `/decks/${deckId}/tags`,
                method: 'POST',
                body: { name }
            }),
            invalidatesTags: [
                { type: TAG_TYPES.DECK_TAGS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }
            ]
        }),
        removeDeckTag: builder.mutation({
            query: ({ deckId, tagId }) => ({
                url: `/decks/${deckId}/tags/${tagId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [
                { type: TAG_TYPES.DECK_TAGS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }
            ]
        }),
        setDeckTagColour: builder.mutation({
            query: ({ tagId, colour }) => ({
                url: `/tags/${tagId}`,
                method: 'PUT',
                body: { colour }
            }),
            invalidatesTags: [
                { type: TAG_TYPES.DECK_TAGS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }
            ]
        }),
        toggleDeckFavourite: builder.mutation({
            query: ({ deckId }) => ({
                url: `/decks/${deckId}/toggleFavourite`,
                method: 'POST'
            }),
            async onQueryStarted({ deckId, wasFavourite }, { dispatch, getState, queryFulfilled }) {
                // Set by deck id, not by undoing a patch, as a refetch may have reordered the list
                const setFavourite = (isFavourite) => {
                    for (const { endpointName, originalArgs } of api.util.selectInvalidatedBy(
                        getState(),
                        [{ type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }]
                    )) {
                        dispatch(
                            api.util.updateQueryData(endpointName, originalArgs, (draft) => {
                                const deck = draft?.decks?.find((d) => d.id === deckId);
                                if (deck) {
                                    deck.isFavourite = isFavourite;
                                }
                            })
                        );
                    }
                };

                setFavourite(!wasFavourite);

                try {
                    const { data } = await queryFulfilled;
                    setFavourite(data.isFavourite);
                } catch {
                    setFavourite(wasFavourite);
                }
            },
            invalidatesTags: [{ type: TAG_TYPES.DECKS, id: DECKS_LIST_ID }]
        }),
        getStandaloneDecks: builder.query({
            query: () => '/standalone-decks',
            providesTags: [{ type: TAG_TYPES.DECKS, id: 'STANDALONE' }]
        }),
        refreshAccolades: builder.mutation({
            query: (deckId) => ({
                url: `/decks/${deckId}/refresh-accolades`,
                method: 'POST'
            }),
            invalidatesTags: (result, error, deckId) => [
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECKS, id: deckId }
            ]
        }),
        updateAccoladeShown: builder.mutation({
            query: ({ deckId, accoladeId, shown }) => ({
                url: `/decks/${deckId}/accolades/${accoladeId}/shown`,
                method: 'POST',
                body: { shown }
            }),
            invalidatesTags: (result, error, { deckId }) => [
                { type: TAG_TYPES.DECKS, id: DECKS_LIST_ID },
                { type: TAG_TYPES.DECKS, id: deckId }
            ]
        }),
        getActiveSessions: builder.query({
            query: (username) => `/account/${username}/sessions`,
            providesTags: [{ type: TAG_TYPES.SESSIONS, id: SESSIONS_ID }]
        }),
        removeSession: builder.mutation({
            query: ({ username, sessionId }) => ({
                url: `/account/${username}/sessions/${sessionId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [{ type: TAG_TYPES.SESSIONS, id: SESSIONS_ID }]
        }),
        getBlockList: builder.query({
            query: (username) => `/account/${username}/blocklist`,
            providesTags: [{ type: TAG_TYPES.BLOCKLIST, id: BLOCKLIST_ID }]
        }),
        addBlockListEntry: builder.mutation({
            query: ({ username, blockee }) => ({
                url: `/account/${username}/blocklist`,
                method: 'POST',
                body: { username: blockee }
            }),
            invalidatesTags: [{ type: TAG_TYPES.BLOCKLIST, id: BLOCKLIST_ID }]
        }),
        removeBlockListEntry: builder.mutation({
            query: ({ username, blockee }) => ({
                url: `/account/${username}/blocklist/${blockee}`,
                method: 'DELETE'
            }),
            invalidatesTags: [{ type: TAG_TYPES.BLOCKLIST, id: BLOCKLIST_ID }]
        }),
        saveProfile: builder.mutation({
            query: ({ username, details }) => ({
                url: `/account/${username}`,
                method: 'PUT',
                body: { data: details }
            }),
            invalidatesTags: [{ type: TAG_TYPES.USER, id: 'PROFILE' }]
        }),
        uploadBackground: builder.mutation({
            query: ({ username, image }) => ({
                url: `/account/${username}/background`,
                method: 'PUT',
                body: image,
                headers: { 'content-type': image.type }
            })
        }),
        removeBackground: builder.mutation({
            query: (username) => ({
                url: `/account/${username}/background`,
                method: 'DELETE'
            })
        }),
        deleteAccount: builder.mutation({
            query: ({ username, password }) => ({
                url: `/account/${username}/delete`,
                method: 'POST',
                body: { password }
            })
        }),
        findUser: builder.query({
            query: (username) => `/user/${username}`,
            providesTags: [{ type: TAG_TYPES.ADMIN, id: 'USER' }]
        }),
        saveUser: builder.mutation({
            query: (user) => ({
                url: `/user/${user.username}`,
                method: 'PUT',
                body: { userToChange: user }
            }),
            invalidatesTags: [{ type: TAG_TYPES.ADMIN, id: 'USER' }]
        }),
        verifyDeck: builder.mutation({
            query: (deckId) => ({
                url: `/decks/${deckId}/verify`,
                method: 'POST'
            }),
            invalidatesTags: [{ type: TAG_TYPES.ADMIN, id: 'USER' }]
        }),
        verifyAllDecks: builder.mutation({
            query: (username) => ({
                url: `/user/${username}/verifyDecks`,
                method: 'POST'
            }),
            invalidatesTags: [{ type: TAG_TYPES.ADMIN, id: 'USER' }]
        }),
        getBanlist: builder.query({
            query: () => '/banlist/',
            providesTags: [{ type: TAG_TYPES.BANLIST, id: BANLIST_ID }]
        }),
        addBanlist: builder.mutation({
            query: (ip) => ({
                url: '/banlist',
                method: 'POST',
                body: { ip }
            }),
            invalidatesTags: [{ type: TAG_TYPES.BANLIST, id: BANLIST_ID }]
        }),
        deleteBanlist: builder.mutation({
            query: (id) => ({
                url: `/banlist/${id}`,
                method: 'DELETE'
            }),
            invalidatesTags: [{ type: TAG_TYPES.BANLIST, id: BANLIST_ID }]
        }),
        getTournaments: builder.query({
            query: () => '/challonge/tournaments',
            providesTags: [{ type: TAG_TYPES.CHALLONGE, id: CHALLONGE_ID }]
        }),
        getFullTournament: builder.mutation({
            query: (tournamentId) => ({
                url: '/challonge/fullTournament',
                method: 'POST',
                body: { data: tournamentId }
            })
        }),
        getMatches: builder.mutation({
            query: (tournamentId) => ({
                url: '/challonge/matches',
                method: 'POST',
                body: { data: tournamentId }
            })
        }),
        getParticipants: builder.mutation({
            query: (tournamentId) => ({
                url: '/challonge/participants',
                method: 'POST',
                body: { data: tournamentId }
            })
        }),
        attachMatchLink: builder.mutation({
            query: (data) => ({
                url: '/challonge/attachMatchLink',
                method: 'POST',
                body: data
            })
        }),
        getMonthlyStats: builder.query({
            query: (month) => ({ url: '/stats/monthly', params: { month } }),
            keepUnusedDataFor: 300
        }),
        getWrapped: builder.query({
            query: (year) => `/wrapped/${year}`
        }),
        unsubscribe: builder.mutation({
            query: ({ id, token }) => ({
                url: '/unsubscribe',
                method: 'POST',
                body: { id, token }
            })
        }),
        getUserGames: builder.query({
            query: () => '/games',
            providesTags: [{ type: TAG_TYPES.GAMES, id: GAMES_ID }]
        }),
        removeLobbyMessage: builder.mutation({
            query: (messageId) => ({
                url: `/messages/${messageId}`,
                method: 'DELETE'
            }),
            invalidatesTags: [{ type: TAG_TYPES.LOBBY, id: 'MESSAGES' }]
        }),
        getReports: builder.query({
            query: ({ status, page }) => ({ url: '/reports', params: { status, page } }),
            providesTags: [TAG_TYPES.REPORTS]
        }),
        resolveReport: builder.mutation({
            query: ({ id, status, note, deleteMessage }) => ({
                url: `/reports/${id}`,
                method: 'PATCH',
                body: { status, note, deleteMessage }
            }),
            invalidatesTags: [TAG_TYPES.REPORTS]
        }),
        warnFromReport: builder.mutation({
            query: ({ id, term, message, note, deleteMessage }) => ({
                url: `/reports/${id}/warn`,
                method: 'POST',
                body: { term, message, note, deleteMessage }
            }),
            invalidatesTags: [TAG_TYPES.REPORTS]
        }),
        getPendingWarning: builder.query({
            // Keyed by user ID, which the request doesn't need, so accounts never share a result
            query: () => '/warnings/pending',
            providesTags: [TAG_TYPES.WARNINGS]
        }),
        acknowledgeWarning: builder.mutation({
            query: (id) => ({
                url: `/warnings/${id}/acknowledge`,
                method: 'POST'
            }),
            invalidatesTags: [TAG_TYPES.WARNINGS]
        }),
        setChatBanned: builder.mutation({
            query: ({ username, chatBanned }) => ({
                url: `/reports/users/${encodeURIComponent(username)}/chatban`,
                method: 'PUT',
                body: { chatBanned }
            }),
            invalidatesTags: [TAG_TYPES.REPORTS]
        }),
        forceRename: builder.mutation({
            query: ({ username, newUsername }) => ({
                url: `/reports/users/${encodeURIComponent(username)}/rename`,
                method: 'PUT',
                body: { username: newUsername }
            }),
            invalidatesTags: [TAG_TYPES.REPORTS]
        })
    })
});

export const bannersChanged = () => api.util.invalidateTags([TAG_TYPES.BANNERS]);

export const {
    useGetNewsQuery,
    useAddNewsMutation,
    useSaveNewsMutation,
    useDeleteNewsMutation,
    useGetBannersQuery,
    useGetAllBannersQuery,
    useAddBannerMutation,
    useSaveBannerMutation,
    useDeleteBannerMutation,
    useUploadBannerImageMutation,
    useLoginAccountMutation,
    useRegisterAccountMutation,
    useLogoutAccountMutation,
    useForgotPasswordMutation,
    useResetPasswordMutation,
    useActivateAccountMutation,
    useVerifyAuthenticationMutation,
    useAcceptTermsMutation,
    useLinkPatreonMutation,
    useGetPatreonConfigQuery,
    useUnlinkPatreonMutation,
    useGetCardsQuery,
    useGetFactionsQuery,
    useGetDecksQuery,
    useGetAllianceSourceDecksQuery,
    useGetDeckQuery,
    useDeleteDeckMutation,
    useDeleteDecksMutation,
    useSaveDeckMutation,
    useSaveAllianceDeckMutation,
    useGetDeckTagsQuery,
    useAddDeckTagMutation,
    useRemoveDeckTagMutation,
    useSetDeckTagColourMutation,
    useToggleDeckFavouriteMutation,
    useGetStandaloneDecksQuery,
    useRefreshAccoladesMutation,
    useUpdateAccoladeShownMutation,
    useGetActiveSessionsQuery,
    useRemoveSessionMutation,
    useGetBlockListQuery,
    useAddBlockListEntryMutation,
    useRemoveBlockListEntryMutation,
    useSaveProfileMutation,
    useDeleteAccountMutation,
    useUploadBackgroundMutation,
    useRemoveBackgroundMutation,
    useFindUserQuery,
    useSaveUserMutation,
    useVerifyDeckMutation,
    useVerifyAllDecksMutation,
    useGetBanlistQuery,
    useAddBanlistMutation,
    useDeleteBanlistMutation,
    useGetTournamentsQuery,
    useGetFullTournamentMutation,
    useGetMatchesMutation,
    useGetParticipantsMutation,
    useAttachMatchLinkMutation,
    useGetMonthlyStatsQuery,
    useGetUserGamesQuery,
    useGetWrappedQuery,
    useUnsubscribeMutation,
    useRemoveLobbyMessageMutation,
    useGetReportsQuery,
    useResolveReportMutation,
    useSetChatBannedMutation,
    useForceRenameMutation,
    useWarnFromReportMutation,
    useGetPendingWarningQuery,
    useAcknowledgeWarningMutation
} = api;

export default api;
