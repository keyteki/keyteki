import { faHeart as faHeartRegular } from '@fortawesome/free-regular-svg-icons';
import {
    faCheck,
    faFileImport,
    faHeart,
    faPlus,
    faRefresh,
    faSearch,
    faTrash
} from '@fortawesome/free-solid-svg-icons';
import { Button, Checkbox } from '@heroui/react';
import classNames from 'classnames';
import debounce from 'lodash.debounce';
import moment from 'moment';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import Icon from '../Icon';

import { Constants } from '../../constants';
import {
    useGetDeckTagsQuery,
    useGetDecksQuery,
    useGetStandaloneDecksQuery,
    useToggleDeckFavouriteMutation
} from '../../redux/api';
import { cardsActions } from '../../redux/slices/cardsSlice';
import ReactTable from '../Table/ReactTable';
import Field from '../Site/Field';
import CardBack from './CardBack';
import DeckSetFilter from './DeckSetFilter';
import DeckTag from './DeckTag';
import DeckTagFilter from './DeckTagFilter';

const DeckTags = ({ tags }) =>
    tags?.length > 0 ? (
        <span className='flex min-w-0 shrink gap-1 overflow-hidden'>
            {tags.map((tag) => (
                <DeckTag key={tag.id} tag={tag} className='max-w-24 shrink-0' />
            ))}
        </span>
    ) : null;

const FavouriteToggle = ({ deck, readOnly, t }) => {
    const [toggleFavourite, { isLoading }] = useToggleDeckFavouriteMutation();

    if (readOnly) {
        return deck.isFavourite ? (
            <Icon icon={faHeart} className='text-gold' label={t('Favourite')} />
        ) : null;
    }

    return (
        <Button
            aria-label={t('Favourite {{name}}', { name: deck.name })}
            aria-pressed={!!deck.isFavourite}
            className='shrink-0 text-gold'
            isDisabled={isLoading}
            isIconOnly
            size='sm'
            variant='ghost'
            onPress={() => toggleFavourite({ deckId: deck.id, wasFavourite: !!deck.isFavourite })}
        >
            <Icon icon={deck.isFavourite ? faHeart : faHeartRegular} />
        </Button>
    );
};

/**
 * @typedef DeckListProps
 * @property {Deck} [activeDeck] The currently selected deck
 * @property {boolean} [noFilter] Whether or not to enable filtering
 * @property {function(Deck): void} [onDeckSelected] Callback fired when a deck is selected
 * @property {boolean} [standaloneDecks] Only load standalone decks rather than the user decks
 */

/**
 * @param {DeckListProps} props
 */
const DeckList = ({
    deckFilter,
    hideActionButtons = false,
    onDeckSelected,
    onDeleteDecks,
    onImportDeck,
    onNavigateAllianceDeck,
    onSelectionChange,
    selectedRows,
    selectedDeckCount = 0,
    standaloneDecks = false,
    expansions = Constants.Expansions
}) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const normalizeFilterEntry = useCallback(([key, value]) => {
        if (key === 'expansion') {
            return {
                name: key,
                value: Array.isArray(value)
                    ? value.map((expansion) =>
                          typeof expansion === 'object' ? expansion.value : expansion
                      )
                    : value
            };
        }

        return { name: key, value };
    }, []);
    const initialExpansions = deckFilter?.expansion || expansions;
    const [selectedExpansions, setSelectedExpansions] = useState(initialExpansions);
    const [activeFilters, setActiveFilters] = useState(
        deckFilter ? Object.entries(deckFilter).map(normalizeFilterEntry) : []
    );
    const [selectedTagIds, setSelectedTagIds] = useState([]);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const filterInputs = useRef({ name: '', expansions: initialExpansions, tagIds: [] });
    const refetchRef = useRef(null);

    const decks = useSelector((state) =>
        standaloneDecks ? state.cards.standaloneDecks : state.cards.decks
    );
    const selectedDeck = useSelector((state) =>
        standaloneDecks ? null : state.cards.selectedDeck
    );
    const authToken = useSelector((state) => state.auth.token);
    const refreshToken = useSelector((state) => state.auth.refreshToken);
    const hasAuth = Boolean(authToken || refreshToken);
    const shouldUseRemoteDecks = !standaloneDecks && hasAuth;
    const useDecksQuery = (queryArgs) =>
        useGetDecksQuery(queryArgs, {
            skip: !shouldUseRemoteDecks
        });

    const { data: tagData } = useGetDeckTagsQuery(undefined, { skip: !shouldUseRemoteDecks });
    const tags = useMemo(() => tagData?.tags ?? [], [tagData]);

    const buildFilters = useCallback(
        (nameValue, expansionValues, tagIds) => {
            let filters = [];
            if (nameValue) {
                filters.push({ name: 'name', value: nameValue });
            }

            const selectedExpansionValues = Array.isArray(expansionValues)
                ? expansionValues.map((expansion) => expansion.value)
                : [];
            const allExpansionValues = Array.isArray(expansions)
                ? expansions.map((expansion) => expansion.value)
                : [];
            const hasPartialExpansionFilter =
                selectedExpansionValues.length > 0 &&
                selectedExpansionValues.length < allExpansionValues.length;
            const hasNoExpansionSelection =
                Array.isArray(expansionValues) && expansionValues.length === 0;

            if (hasPartialExpansionFilter || hasNoExpansionSelection) {
                filters.push({
                    name: 'expansion',
                    value: selectedExpansionValues
                });
            }

            if (tagIds?.length > 0) {
                filters.push({ name: 'tags', value: tagIds });
            }

            if (deckFilter) {
                filters = filters.concat(Object.entries(deckFilter).map(normalizeFilterEntry));
            }

            return filters;
        },
        [deckFilter, expansions, normalizeFilterEntry]
    );

    const buildFiltersRef = useRef(buildFilters);
    buildFiltersRef.current = buildFilters;

    // One debounce for the component's life that reads the latest inputs when it fires, as a
    // parent can pass a new deckFilter each render and a replaced debounce would still fire
    const updateFilters = useMemo(
        () =>
            debounce(() => {
                const { name, expansions: nextExpansions, tagIds } = filterInputs.current;
                setActiveFilters(buildFiltersRef.current(name, nextExpansions, tagIds));
            }, 500),
        []
    );

    useEffect(() => () => updateFilters.cancel(), [updateFilters]);

    useGetStandaloneDecksQuery(undefined, { skip: !standaloneDecks });

    const onRowClick = (deck) => {
        if (!standaloneDecks) {
            dispatch(cardsActions.selectDeck(deck));
        }
        if (onDeckSelected) {
            onDeckSelected(deck);
        }
    };

    const onSetsChange = useCallback(
        (nextValues) => {
            setSelectedExpansions(nextValues);
            filterInputs.current.expansions = nextValues;
            updateFilters();
        },
        [updateFilters]
    );

    const onTagsChange = useCallback(
        (nextTagIds) => {
            setSelectedTagIds(nextTagIds);
            filterInputs.current.tagIds = nextTagIds;
            updateFilters();
            updateFilters.flush();
        },
        [updateFilters]
    );

    useEffect(() => {
        if (!tagData) {
            return;
        }

        const remaining = selectedTagIds.filter((id) => tags.some((tag) => tag.id === id));
        if (remaining.length !== selectedTagIds.length) {
            onTagsChange(remaining);
        }
    }, [onTagsChange, selectedTagIds, tagData, tags]);

    const columns = useMemo(() => {
        const baseColumns = [
            {
                accessorKey: 'id',
                header: '',
                cell: ({ row }) => (
                    <div className='h-10 w-7 px-0 [&_canvas]:!h-full [&_canvas]:!w-full [&_canvas]:!max-h-full [&_canvas]:!max-w-full'>
                        <CardBack
                            deck={row.original}
                            imageClassName='!h-full !w-full !max-h-full !max-w-full'
                        />
                    </div>
                ),
                enableColumnFilter: false,
                meta: { className: 'w-11', colWidth: '44px', sortable: false }
            },
            {
                accessorKey: 'name',
                header: t('Name'),
                cell: ({ row }) => (
                    <span className='flex min-w-0 items-center gap-2'>
                        <span
                            className={classNames('min-w-0 truncate', {
                                'font-medium text-ink': selectedDeck?.id === row.original.id,
                                'text-danger': row.original.status?.basicRules === false
                            })}
                            title={row.original.name}
                        >
                            {row.original.name}
                        </span>
                        <DeckTags tags={row.original.tags} />
                    </span>
                ),
                enableColumnFilter: false,
                meta: { className: 'min-w-0' }
            },
            {
                accessorKey: 'expansion',
                header: t('Set'),
                cell: ({ row }) => (
                    <div className='text-center'>
                        <img
                            className='m-0.5 inline-block max-w-4 light:invert'
                            src={Constants.SetIconPaths[row.original.expansion]}
                        />
                    </div>
                ),
                enableColumnFilter: false,
                meta: { className: 'text-center', colWidth: '48px' }
            },
            {
                accessorKey: 'lastUpdated',
                header: t('Added'),
                cell: ({ row }) => (
                    <span className='text-xs tabular-nums text-ink-dim'>
                        {moment(row.original.lastUpdated).format('YYYY-MM-DD')}
                    </span>
                ),
                enableColumnFilter: false,
                meta: {
                    className: 'text-center whitespace-nowrap',
                    colWidth: '100px',
                    sortDescFirst: true
                }
            }
        ];

        if (!standaloneDecks) {
            baseColumns.push({
                accessorKey: 'winRate',
                header: t('Win %'),
                cell: ({ row }) => (
                    <span className='tabular-nums'>{row.original.winRate?.toFixed(2)}%</span>
                ),
                enableColumnFilter: false,
                meta: { className: 'text-center whitespace-nowrap', colWidth: '72px' }
            });
        }

        if (!standaloneDecks) {
            baseColumns.push({
                accessorKey: 'isFavourite',
                header: () => <Icon icon={faHeart} label={t('Favourite')} />,
                cell: ({ row }) => (
                    <div className='flex justify-center'>
                        <FavouriteToggle deck={row.original} readOnly={!hasAuth} t={t} />
                    </div>
                ),
                enableColumnFilter: false,
                meta: {
                    className: 'text-center',
                    colWidth: '44px',
                    sortDescFirst: true,
                    sortLabels: { descending: t('Favourites first') }
                }
            });
        }

        baseColumns.push({
            accessorKey: 'isAlliance',
            header: t('A'),
            cell: ({ row }) => (
                <div className='text-center text-gold'>
                    {row.original.isAlliance ? <Icon icon={faCheck} /> : null}
                </div>
            ),
            enableColumnFilter: false,
            meta: { className: 'text-center', colWidth: '36px' }
        });

        return baseColumns;
    }, [hasAuth, selectedDeck, standaloneDecks, t]);

    const filteredDecks = useMemo(() => {
        const localDecks = Array.isArray(decks) ? decks : [];

        if (shouldUseRemoteDecks) {
            return localDecks;
        }

        const filters = activeFilters || [];
        if (filters.length === 0) {
            return localDecks;
        }

        return localDecks.filter((deck) =>
            filters.every((filter) => {
                if (filter.name === 'expansion') {
                    return (
                        Array.isArray(filter.value) &&
                        filter.value.map(String).includes(String(deck.expansion))
                    );
                }

                if (filter.name === 'isAlliance') {
                    return Boolean(deck.isAlliance) === Boolean(filter.value);
                }

                if (filter.name === 'name') {
                    const deckName = (deck.name || '').toLowerCase();
                    const expected = String(filter.value || '').toLowerCase();
                    return deckName.includes(expected);
                }

                return true;
            })
        );
    }, [activeFilters, decks, shouldUseRemoteDecks]);

    const tableButtons = useMemo(() => {
        if (standaloneDecks || hideActionButtons) {
            return [];
        }

        return [
            {
                icon: <Icon icon={faFileImport} />,
                label: t('Import Deck'),
                onPress: onImportDeck,
                color: 'primary'
            },
            {
                icon: <Icon icon={faPlus} />,
                label: t('Build Alliance Deck'),
                onPress: onNavigateAllianceDeck,
                color: 'tertiary'
            },
            {
                icon: <Icon icon={faTrash} />,
                label:
                    selectedDeckCount > 0 ? `${t('Delete')} (${selectedDeckCount})` : t('Delete'),
                disabled: selectedDeckCount === 0,
                onPress: onDeleteDecks,
                color: 'danger'
            }
        ];
    }, [
        onDeleteDecks,
        onImportDeck,
        onNavigateAllianceDeck,
        selectedDeckCount,
        hideActionButtons,
        standaloneDecks,
        t
    ]);

    const renderCard = (row, { isSelected, toggleSelected, onPress }) => {
        const deck = row.original;
        const isViewed = selectedDeck?.id === deck.id;

        return (
            <div
                className={classNames('flex items-center gap-3 px-0.5 py-2.5', {
                    'bg-quiet shadow-[inset_3px_0_0_var(--color-gold)]': isViewed
                })}
            >
                {!hideActionButtons && !standaloneDecks && (
                    <Checkbox
                        aria-label={t('Select {{name}}', { name: deck.name })}
                        isSelected={isSelected}
                        onChange={toggleSelected}
                        className='ps-2'
                    >
                        <Checkbox.Content>
                            <Checkbox.Control>
                                <Checkbox.Indicator />
                            </Checkbox.Control>
                        </Checkbox.Content>
                    </Checkbox>
                )}
                <button
                    type='button'
                    onClick={onPress}
                    className='flex min-w-0 flex-1 items-center gap-3 text-left'
                >
                    <CardBack
                        deck={deck}
                        zoom={false}
                        className='h-12 w-8.5 shrink-0'
                        imageClassName='!h-full !w-full'
                    />
                    <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
                        <span
                            className={classNames('truncate text-sm', {
                                'text-danger': deck.status?.basicRules === false,
                                'text-ink': deck.status?.basicRules !== false
                            })}
                        >
                            {deck.name}
                        </span>
                        <span className='flex items-center gap-2 text-xs text-ink-faint'>
                            <img
                                className='size-3.5 light:invert'
                                alt=''
                                src={Constants.SetIconPaths[deck.expansion]}
                            />
                            <span className='tabular-nums'>
                                {moment(deck.lastUpdated).format('YYYY-MM-DD')}
                            </span>
                            {!standaloneDecks && deck.winRate != null && (
                                <span className='tabular-nums'>
                                    {t('{{winRate}}% won', { winRate: deck.winRate.toFixed(0) })}
                                </span>
                            )}
                            {deck.isAlliance && <span className='text-gold'>{t('Alliance')}</span>}
                        </span>
                        {deck.tags?.length > 0 && (
                            <span className='flex flex-wrap gap-1 pt-0.5'>
                                {deck.tags.map((tag) => (
                                    <DeckTag key={tag.id} tag={tag} className='max-w-32' />
                                ))}
                            </span>
                        )}
                    </span>
                </button>
                {!standaloneDecks && <FavouriteToggle deck={deck} readOnly={!hasAuth} t={t} />}
            </div>
        );
    };

    return (
        <div className='flex h-full min-h-0 flex-col gap-3'>
            <div className='flex flex-wrap items-end gap-2'>
                <Field
                    className='min-w-[min(100%,14rem)] flex-1 max-sm:[&>label]:sr-only'
                    label={t('Name')}
                    name='name'
                    placeholder={t('Filter by name')}
                    startContent={<Icon icon={faSearch} className='text-ink-faint' />}
                    onChange={(event) => {
                        filterInputs.current.name = event.target.value.toLowerCase();
                        updateFilters();
                    }}
                />
                <div className='min-w-[min(100%,12rem)] flex-1'>
                    <DeckSetFilter
                        expansions={expansions}
                        label={t('Expansion')}
                        selectedExpansions={selectedExpansions}
                        t={t}
                        onChange={onSetsChange}
                    />
                </div>
                {shouldUseRemoteDecks && tags.length > 0 && (
                    <div className='min-w-[min(100%,10rem)] flex-1'>
                        <DeckTagFilter
                            tags={tags}
                            label={t('Tags')}
                            selectedTagIds={selectedTagIds}
                            t={t}
                            onChange={onTagsChange}
                        />
                    </div>
                )}
                {shouldUseRemoteDecks ? (
                    <Button
                        aria-label={t('Refresh')}
                        className='shrink-0 text-ink-dim'
                        isIconOnly
                        variant='ghost'
                        onPress={() => {
                            setIsRefreshing(true);
                            refetchRef.current?.();
                            setTimeout(() => setIsRefreshing(false), 500);
                        }}
                    >
                        <Icon icon={faRefresh} className={isRefreshing ? 'animate-spin' : ''} />
                    </Button>
                ) : null}
            </div>

            <div className='min-h-0 flex-1'>
                <ReactTable
                    buttons={tableButtons}
                    fillHeight
                    columns={columns}
                    data={filteredDecks}
                    dataLoadFn={useDecksQuery}
                    dataLoadArg={
                        shouldUseRemoteDecks
                            ? {
                                  filter: activeFilters
                              }
                            : undefined
                    }
                    dataProperty='decks'
                    renderCard={renderCard}
                    disableSelection={hideActionButtons || standaloneDecks}
                    pageSizeOptions={[15, 25, 50]}
                    refetchRef={refetchRef}
                    remote={shouldUseRemoteDecks}
                    defaultSort={[{ id: 'lastUpdated', desc: true }]}
                    selectedRows={selectedRows}
                    startPageSize={15}
                    tableClassName='table-fixed'
                    getRowClassName={(row) =>
                        selectedDeck?.id === row.original.id
                            ? '[&>td]:bg-quiet [&>td:first-child]:shadow-[inset_3px_0_0_var(--color-gold)]'
                            : ''
                    }
                    onRowSelectionChange={(rows) =>
                        onSelectionChange
                            ? onSelectionChange(rows.map((row) => row.original))
                            : null
                    }
                    onRowClick={(row) => onRowClick(row.original)}
                />
            </div>
        </div>
    );
};

DeckList.displayName = 'DeckList';
export default DeckList;
