import {
    faArrowDownWideShort,
    faArrowUpShortWide,
    faFilter,
    faRefresh
} from '@fortawesome/free-solid-svg-icons';
import { Button, Checkbox, Popover, Table } from '@heroui/react';
import classNamesFn from 'classnames';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Icon from '../Icon';
import Field from '../Site/Field';
import LoadingSpinner from '../Site/LoadingSpinner';
import Notice from '../Site/Notice';
import Pager from '../Site/Pager';
import SelectField from '../Site/SelectField';

const buttonProps = (button) => {
    const kind = button.variant || button.color;

    if (kind === 'danger' || kind === 'red') {
        return { variant: 'ghost', className: classNamesFn('text-danger', button.className) };
    }

    return {
        variant: kind === 'primary' || !kind ? 'primary' : 'tertiary',
        className: button.className
    };
};

const normalizeSort = (sort) => {
    const firstSort = Array.isArray(sort) ? sort[0] : sort;
    if (firstSort?.column) {
        return {
            column: firstSort.column,
            direction: firstSort.direction
        };
    }

    if (!firstSort?.id) {
        return {};
    }

    return {
        column: firstSort.id,
        direction: firstSort.desc ? 'descending' : 'ascending'
    };
};

const toQuerySort = (sortDescriptor) =>
    sortDescriptor?.column
        ? [{ id: sortDescriptor.column, desc: sortDescriptor.direction === 'descending' }]
        : [];

const getRowId = (row, fallback = 0) => String(row?.id ?? row?.uuid ?? row?.key ?? fallback);

const toHeaderNode = (value, context = {}) =>
    typeof value === 'function' ? value(context) : value || '';

const toCellNode = (column, rowData) => {
    if (!column?.cell) {
        const fallback = rowData?.[column?.accessorKey];
        if (fallback !== undefined && fallback !== null) {
            return fallback;
        }

        return '';
    }

    if (typeof column.cell !== 'function') {
        return column.cell;
    }

    return column.cell({
        row: {
            original: rowData,
            index: rowData.__reactTableIndex || 0,
            id: rowData.__reactTableId || ''
        }
    });
};

const getColumnValue = (column, rowData) => {
    if (typeof column?.accessorFn === 'function') {
        return column.accessorFn(rowData);
    }

    if (column?.accessorKey) {
        return rowData?.[column.accessorKey];
    }

    return rowData?.[column?.id];
};

const compareSortValues = (left, right) => {
    if (left == null && right == null) {
        return 0;
    }

    if (left == null) {
        return -1;
    }

    if (right == null) {
        return 1;
    }

    if (typeof left === 'number' && typeof right === 'number') {
        return left - right;
    }

    return String(left).localeCompare(String(right), undefined, { sensitivity: 'base' });
};

const toLegacyRow = (value) => {
    const row = value?.__reactTableOriginal || value;

    return {
        original: row,
        index: row?.__reactTableIndex || 0,
        id: row?.__reactTableId || row?.id
    };
};

const getRowKey = (value) => {
    if (value && typeof value === 'object') {
        return String(value?.id || value?.key || value?.__reactTableId || value?.uuid || value);
    }

    return String(value);
};

const areSetEqual = (left = new Set(), right = new Set()) => {
    if (left === right) {
        return true;
    }

    if (left.size !== right.size) {
        return false;
    }

    for (const value of left) {
        if (!right.has(value)) {
            return false;
        }
    }

    return true;
};

const areSortDescriptorsEqual = (left = {}, right = {}) =>
    left?.column === right?.column && left?.direction === right?.direction;

const areObjectsEqual = (left = {}, right = {}) => {
    try {
        return JSON.stringify(left) === JSON.stringify(right);
    } catch {
        return false;
    }
};

function ReactTable({
    buttons = [],
    classNames,
    columns,
    data,
    dataLoadArg = null,
    dataLoadFn,
    dataProperty = 'data',
    defaultColumnFilters = {},
    defaultSort,
    disableSelection = false,
    emptyContent,
    isError: localIsError = false,
    isLoading: localIsLoading = false,
    onPageChanged,
    onPageSizeChanged,
    onRefresh,
    renderCard,
    onRowClick,
    onRowSelectionChange,
    pageSizeOptions = [10, 25, 50],
    refetchRef,
    remote = false,
    getRowClassName,
    selectedRows,
    startPageNumber = 0,
    startPageSize = 10,
    tableClassName = '',
    fillHeight = false
}) {
    const { t } = useTranslation();
    const [pageSize, setPageSize] = useState(startPageSize);
    const [page, setPage] = useState(startPageNumber);
    const [columnFilters, setColumnFilters] = useState(defaultColumnFilters || {});
    const [internalSelectedKeys, setInternalSelectedKeys] = useState(new Set());
    const [sortDescriptor, setSortDescriptor] = useState(() => normalizeSort(defaultSort));
    const [filterOpen, setFilterOpen] = useState({});
    const isControlledSelection = selectedRows !== undefined;
    const selectedRowsSet = useMemo(() => {
        if (!selectedRows || selectedRows === 'all') {
            return new Set();
        }

        return new Set(selectedRows.map((key) => getRowKey(key)));
    }, [selectedRows]);
    const selectedKeys = isControlledSelection ? selectedRowsSet : internalSelectedKeys;
    const showSelection = !disableSelection;

    const normalizedColumns = useMemo(
        () =>
            (columns || []).map((column, index) => ({
                ...column,
                id: column.id || column.accessorKey || `column-${index}`,
                isRowHeader: column.isRowHeader ?? index === 0,
                __columnIndex: index
            })),
        [columns]
    );

    const columnById = useMemo(() => {
        return normalizedColumns.reduce((acc, column) => {
            acc[column.id] = column;
            return acc;
        }, {});
    }, [normalizedColumns]);

    useEffect(() => {
        const nextFilters = defaultColumnFilters || {};
        if (areObjectsEqual(columnFilters, nextFilters)) {
            return;
        }

        setColumnFilters(nextFilters);
    }, [columnFilters, defaultColumnFilters]);

    // Reset during render rather than in an effect, so the old page isn't requested with new filters
    const dataLoadArgKey = JSON.stringify(dataLoadArg ?? null);
    const [pagedDataLoadArgKey, setPagedDataLoadArgKey] = useState(dataLoadArgKey);
    if (dataLoadArgKey !== pagedDataLoadArgKey) {
        setPagedDataLoadArgKey(dataLoadArgKey);
        setPage(0);
    }

    const queryArgs = useMemo(() => {
        const payload = {
            columnFilters: Object.entries(columnFilters).map(([id, value]) => ({ id, value })),
            pageIndex: page + 1,
            pageSize,
            sorting: toQuerySort(sortDescriptor)
        };

        return dataLoadArg ? { ...payload, ...dataLoadArg } : payload;
    }, [columnFilters, page, pageSize, sortDescriptor, dataLoadArg]);

    const queryResult = dataLoadFn ? dataLoadFn(queryArgs) : null;
    const response = queryResult?.data;

    const isLoading = remote ? queryResult?.isLoading : localIsLoading;
    const isError = remote ? queryResult?.isError : localIsError;
    const refetch = remote ? queryResult?.refetch || onRefresh : onRefresh;

    if (refetchRef) {
        refetchRef.current = refetch;
    }

    const remoteRows = remote ? response?.[dataProperty] || [] : [];
    const localRows = remote ? [] : data || [];
    const tableRows = remote ? remoteRows : localRows;

    const normalizedRows = useMemo(() => {
        const rows = (tableRows || [])
            .filter((row) => {
                if (remote) {
                    return true;
                }

                return Object.entries(columnFilters).every(([columnId, value]) => {
                    if (value === undefined || value === null || String(value).trim() === '') {
                        return true;
                    }

                    const column = columnById[columnId];
                    if (!column) {
                        return true;
                    }

                    const cellValue = getColumnValue(column, row);
                    if (cellValue === undefined || cellValue === null) {
                        return false;
                    }

                    const next = String(cellValue).toLowerCase();
                    return next.includes(String(value).toLowerCase());
                });
            })
            .map((row, index) => ({
                ...row,
                __reactTableId: getRowId(row, index),
                __reactTableIndex: index
            }));

        const sortedColumn = sortDescriptor?.column;
        if (!sortedColumn) {
            return rows;
        }

        const sortColumn = columnById[sortedColumn];
        if (!sortColumn) {
            return rows;
        }

        const direction = sortDescriptor?.direction === 'descending' ? -1 : 1;
        return [...rows].sort(
            (left, right) =>
                compareSortValues(
                    getColumnValue(sortColumn, left),
                    getColumnValue(sortColumn, right)
                ) * direction
        );
    }, [columnById, columnFilters, remote, sortDescriptor, tableRows]);

    const totalCount = remote ? response?.totalCount || 0 : normalizedRows.length;
    const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
    const start = page * pageSize;
    const end = start + pageSize;
    const pageRows = useMemo(
        () => (remote ? normalizedRows : normalizedRows.slice(start, end)),
        [remote, normalizedRows, start, end]
    );
    const allRows = useMemo(
        () => new Map(normalizedRows.map((row) => [String(row.__reactTableId), row])),
        [normalizedRows]
    );

    useEffect(() => {
        const maxPage = Math.max(0, pageCount - 1);
        if (page <= maxPage) {
            return;
        }

        setPage(maxPage);
    }, [page, pageCount]);

    const pageSizeKey = String(pageSize);
    const headerCollectionKey = `${sortDescriptor?.column || 'none'}:${
        sortDescriptor?.direction || 'none'
    }:${Object.keys(columnFilters).sort().join(',')}`;
    const setFilter = (columnId, value) => {
        setPage(0);
        setColumnFilters((previous) => {
            const next = { ...previous };

            if (value === undefined || value === null || String(value).trim() === '') {
                delete next[columnId];
            } else {
                next[columnId] = value;
            }

            return next;
        });
    };

    const updatePage = (nextPage, triggerCallback = true) => {
        setPage((currentPage) => {
            const max = Math.max(0, pageCount - 1);
            const safePage = Math.min(Math.max(0, nextPage), max);
            if (safePage === currentPage) {
                return currentPage;
            }

            if (triggerCallback) {
                onPageChanged?.(safePage);
            }

            return safePage;
        });
    };

    const updatePageSize = (nextPageSize) => {
        setPage(0);
        setPageSize(nextPageSize);
        onPageSizeChanged?.(nextPageSize);
    };

    const toggleFilter = (columnId) =>
        setFilterOpen((previous) => ({ ...previous, [columnId]: !previous[columnId] }));

    const columnInfo = (column) => {
        const isDataColumn = Boolean(column.accessorKey || column.accessorFn);
        const isGroupingFilter = Boolean(column.meta?.groupingFilter);

        return {
            isGroupingFilter,
            canFilter:
                column.enableColumnFilter !== false &&
                (isDataColumn || isGroupingFilter) &&
                column.meta?.hideFilter !== true,
            canSort: column.meta?.sortable !== false && isDataColumn
        };
    };

    const filterContent = (column) =>
        columnInfo(column).isGroupingFilter ? (
            column.meta.groupingFilter(() => toggleFilter(column.id), column, allRows)
        ) : (
            <Field
                autoFocus
                className='min-w-52 select-text'
                aria-label={t('Filter')}
                placeholder={t('Filter')}
                value={columnFilters[column.id] || ''}
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => setFilter(column.id, event.target.value)}
            />
        );

    const filterPopover = (column, trigger) => (
        <Popover
            isOpen={!!filterOpen[column.id]}
            onOpenChange={(open) =>
                setFilterOpen((previous) => ({ ...previous, [column.id]: open }))
            }
        >
            <Popover.Trigger>{trigger}</Popover.Trigger>
            <Popover.Content offset={12}>
                <Popover.Dialog>{filterContent(column)}</Popover.Dialog>
            </Popover.Content>
        </Popover>
    );

    const refreshButton =
        refetch && !refetchRef ? (
            <Button
                aria-label={t('Refresh')}
                className='ms-auto shrink-0 text-ink-dim'
                isIconOnly
                variant='ghost'
                onPress={() => refetch()}
            >
                <Icon icon={faRefresh} />
            </Button>
        ) : null;

    const hasButtons = buttons.length > 0;
    const topContent = (hasButtons || refreshButton) && (
        <div className='flex flex-wrap items-center gap-2'>
            {buttons.map((button) => (
                <Button
                    key={button.label}
                    {...buttonProps(button)}
                    isDisabled={button.disabled}
                    isPending={button.isLoading}
                    onPress={button.onPress}
                    size={button.size || 'md'}
                >
                    {button.icon}
                    <span
                        className={classNamesFn({
                            'max-sm:sr-only':
                                renderCard &&
                                buttonProps(button).variant !== 'primary' &&
                                button.icon
                        })}
                    >
                        {button.label}
                    </span>
                </Button>
            ))}
            {refreshButton}
        </div>
    );

    if (isLoading) {
        return <LoadingSpinner />;
    }

    if (isError) {
        return (
            <Notice kind='error'>
                {t('Something went wrong loading this list. Please try again.')}
            </Notice>
        );
    }

    const current = page + 1;
    const emptyMessage = emptyContent || (
        <p className='py-8 text-center text-sm text-ink-dim'>
            {t('There is nothing to show here yet.')}
        </p>
    );

    const updateSelection = (next) => {
        const selectionChanged = !areSetEqual(selectedKeys, next);

        if (!isControlledSelection) {
            setInternalSelectedKeys((currentKeys) =>
                areSetEqual(currentKeys, next) ? currentKeys : next
            );
        }

        if (!selectionChanged || !onRowSelectionChange) {
            return;
        }

        onRowSelectionChange(
            Array.from(next)
                .map((key) => allRows.get(String(key)))
                .filter(Boolean)
                .map(toLegacyRow)
        );
    };

    const toggleRowSelected = (id) => {
        const next = new Set(selectedKeys);
        if (next.has(id)) {
            next.delete(id);
        } else {
            next.add(id);
        }
        updateSelection(next);
    };

    const sortOptions = normalizedColumns
        .filter((column) => columnInfo(column).canSort)
        .flatMap((column) => {
            const name = toHeaderNode(column.header, { column });
            const labels = column.meta?.sortLabels || {
                ascending: t('{{name}}, ascending', { name }),
                descending: t('{{name}}, descending', { name })
            };
            const entries = Object.entries(labels);
            if (column.meta?.sortDescFirst) {
                entries.reverse();
            }

            return entries.map(([direction, label]) => ({
                id: `${column.id}:${direction}`,
                label
            }));
        });

    const cardList = renderCard && (
        <div className='flex min-h-0 flex-1 flex-col gap-3 sm:hidden'>
            {(sortOptions.length > 0 || normalizedColumns.some((c) => columnInfo(c).canFilter)) && (
                <div className='flex flex-wrap gap-2'>
                    {sortOptions.length > 0 && (
                        <SelectField
                            className='min-w-0 flex-1'
                            aria-label={t('Sort by')}
                            items={sortOptions}
                            value={
                                sortDescriptor?.column
                                    ? `${sortDescriptor.column}:${sortDescriptor.direction}`
                                    : null
                            }
                            placeholder={t('Sort by')}
                            renderValue={(key) =>
                                t('Sort: {{label}}', {
                                    label: sortOptions.find((option) => option.id === key)?.label
                                })
                            }
                            onChange={(key) => {
                                const [column, direction] = String(key).split(':');
                                setSortDescriptor({ column, direction });
                                setPage(0);
                            }}
                        />
                    )}
                    {normalizedColumns
                        .filter((column) => columnInfo(column).canFilter)
                        .map((column) => (
                            <React.Fragment key={column.id}>
                                {filterPopover(
                                    column,
                                    <Button
                                        variant='tertiary'
                                        className={classNamesFn({
                                            'text-gold': columnFilters[column.id]
                                        })}
                                    >
                                        <Icon icon={faFilter} />
                                        {toHeaderNode(column.header, { column })}
                                    </Button>
                                )}
                            </React.Fragment>
                        ))}
                </div>
            )}
            {pageRows.length === 0 ? (
                emptyMessage
            ) : (
                <ul className='min-h-0 overflow-y-auto border-t border-gold-hair'>
                    {pageRows.map((item) => (
                        <li key={item.__reactTableId} className='border-b border-gold-hair'>
                            {renderCard(toLegacyRow(item), {
                                isSelected: selectedKeys.has(item.__reactTableId),
                                toggleSelected: () => toggleRowSelected(item.__reactTableId),
                                onPress: () => onRowClick?.(toLegacyRow(item))
                            })}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );

    const smallestPageSize = Math.min(...pageSizeOptions);

    return (
        <div
            className={classNamesFn(
                'flex flex-col gap-3',
                { 'h-full min-h-0': fillHeight },
                classNames?.base
            )}
        >
            {topContent}
            {cardList}
            <Table
                aria-label={t('Data table')}
                variant='secondary'
                className={classNamesFn(
                    { 'flex min-h-0 flex-1 flex-col overflow-hidden': fillHeight },
                    { 'max-sm:hidden': renderCard }
                )}
            >
                <Table.ScrollContainer className={fillHeight ? 'min-h-0 flex-1 overflow-auto' : ''}>
                    <Table.Content
                        aria-label={t('Data table')}
                        className={tableClassName}
                        selectedKeys={showSelection ? selectedKeys : undefined}
                        selectionMode={showSelection ? 'multiple' : 'none'}
                        selectionStyle={showSelection ? 'checkbox' : undefined}
                        sortDescriptor={sortDescriptor}
                        onRowAction={
                            onRowClick
                                ? (key) => {
                                      const row = allRows.get(String(key));
                                      if (row) {
                                          onRowClick(toLegacyRow(row));
                                      }
                                  }
                                : undefined
                        }
                        onSortChange={(nextSort) => {
                            const nextDescriptor = normalizeSort(nextSort);
                            if (
                                nextDescriptor?.column &&
                                nextDescriptor.column !== sortDescriptor?.column &&
                                columnById[nextDescriptor.column]?.meta?.sortDescFirst
                            ) {
                                nextDescriptor.direction = 'descending';
                            }

                            if (areSortDescriptorsEqual(sortDescriptor, nextDescriptor)) {
                                return;
                            }

                            setSortDescriptor(nextDescriptor);
                            setPage(0);
                        }}
                        onSelectionChange={(nextKeys) => {
                            if (!showSelection) {
                                return;
                            }

                            updateSelection(
                                nextKeys === 'all'
                                    ? new Set(pageRows.map((row) => row.__reactTableId))
                                    : new Set(nextKeys || [])
                            );
                        }}
                    >
                        <Table.Header>
                            {showSelection ? (
                                <Table.Column
                                    key='selection'
                                    className='w-10 pe-0'
                                    isRowHeader={false}
                                >
                                    <Checkbox aria-label={t('Select all rows')} slot='selection'>
                                        <Checkbox.Control>
                                            <Checkbox.Indicator />
                                        </Checkbox.Control>
                                    </Checkbox>
                                </Table.Column>
                            ) : null}
                            <Table.Collection key={headerCollectionKey} items={normalizedColumns}>
                                {(column) => {
                                    const headerClassName = column.meta?.className || '';
                                    const { canFilter, canSort } = columnInfo(column);
                                    const isSortedColumn = sortDescriptor?.column === column.id;

                                    return (
                                        <Table.Column
                                            key={column.id}
                                            allowsSorting={canSort}
                                            className={headerClassName}
                                            isRowHeader={column.isRowHeader}
                                            style={{
                                                width: column.meta?.colWidth,
                                                textAlign: headerClassName.includes('text-right')
                                                    ? 'right'
                                                    : headerClassName.includes('text-center')
                                                      ? 'center'
                                                      : 'left'
                                            }}
                                        >
                                            <div
                                                className={classNamesFn('flex items-center gap-1', {
                                                    'justify-center':
                                                        headerClassName.includes('text-center')
                                                })}
                                            >
                                                <span className='truncate'>
                                                    {toHeaderNode(column.header, { column })}
                                                </span>
                                                {isSortedColumn && (
                                                    <Icon
                                                        aria-hidden
                                                        className='text-xs text-gold'
                                                        icon={
                                                            sortDescriptor.direction ===
                                                            'descending'
                                                                ? faArrowDownWideShort
                                                                : faArrowUpShortWide
                                                        }
                                                    />
                                                )}
                                                {canFilter &&
                                                    filterPopover(
                                                        column,
                                                        <button
                                                            type='button'
                                                            aria-label={t('Filter')}
                                                            className={classNamesFn(
                                                                'px-1 py-0.5 text-xs',
                                                                columnFilters[column.id]
                                                                    ? 'text-gold'
                                                                    : 'text-ink-faint hover:text-ink-dim'
                                                            )}
                                                        >
                                                            <Icon icon={faFilter} />
                                                        </button>
                                                    )}
                                            </div>
                                        </Table.Column>
                                    );
                                }}
                            </Table.Collection>
                        </Table.Header>
                        <Table.Body items={pageRows} renderEmptyState={() => emptyMessage}>
                            {(item) => (
                                <Table.Row
                                    id={item.__reactTableId}
                                    key={item.__reactTableId}
                                    className={
                                        getRowClassName ? getRowClassName(toLegacyRow(item)) : ''
                                    }
                                >
                                    {showSelection ? (
                                        <Table.Cell className='w-10 pe-0'>
                                            <Checkbox aria-label={t('Select row')} slot='selection'>
                                                <Checkbox.Control>
                                                    <Checkbox.Indicator />
                                                </Checkbox.Control>
                                            </Checkbox>
                                        </Table.Cell>
                                    ) : null}
                                    <Table.Collection items={normalizedColumns}>
                                        {(column) => (
                                            <Table.Cell
                                                className={column.meta?.className || ''}
                                                key={column.id}
                                            >
                                                {toCellNode(column, item)}
                                            </Table.Cell>
                                        )}
                                    </Table.Collection>
                                </Table.Row>
                            )}
                        </Table.Body>
                    </Table.Content>
                </Table.ScrollContainer>
            </Table>
            {totalCount > smallestPageSize && (
                <div className='flex shrink-0 flex-wrap items-center gap-3'>
                    {pageCount > 1 && (
                        <Pager
                            className='w-auto'
                            page={current}
                            total={pageCount}
                            onChange={(nextPage) => updatePage(nextPage - 1)}
                        />
                    )}
                    <span
                        className={classNamesFn('text-sm tabular-nums text-ink-dim', {
                            'max-sm:hidden': pageCount > 1
                        })}
                    >
                        {pageCount > 1
                            ? t('Page {{page}} of {{pages}}, {{count}} in all', {
                                  page: current,
                                  pages: pageCount,
                                  count: totalCount
                              })
                            : t('{{count}} in all', { count: totalCount })}
                    </span>
                    <SelectField
                        aria-label={t('Rows per page')}
                        className='ms-auto w-20 max-sm:hidden'
                        value={pageSizeKey}
                        onChange={(key) => {
                            const nextPageSize = parseInt(String(key), 10);
                            if (!Number.isNaN(nextPageSize) && nextPageSize !== pageSize) {
                                updatePageSize(nextPageSize);
                            }
                        }}
                        items={pageSizeOptions.map((option) => ({
                            id: option.toString(),
                            label: option.toString()
                        }))}
                    />
                </div>
            )}
        </div>
    );
}

export default ReactTable;
