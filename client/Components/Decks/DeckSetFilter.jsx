import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, Popover } from '@heroui/react';
import Icon from '../Icon';
import { faChevronDown, faChevronUp, faXmark } from '@fortawesome/free-solid-svg-icons';

const DeckSetFilter = ({ expansions = [], selectedExpansions = [], onChange, label, t }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const triggerRef = useRef(null);
    const searchRef = useRef(null);
    const panelId = 'deck-set-filter-popover';

    const filteredExpansions = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) {
            return expansions;
        }

        return expansions.filter((expansion) =>
            String(expansion.label || expansion.name || expansion.value)
                .toLowerCase()
                .includes(query)
        );
    }, [expansions, search]);

    const isSetSelected = useCallback(
        (value) => selectedExpansions.some((expansion) => expansion.value === value),
        [selectedExpansions]
    );
    const allSetsSelected =
        expansions.length > 0 && selectedExpansions.length === expansions.length;
    const triggerLabel = allSetsSelected
        ? t('All sets')
        : selectedExpansions.length > 0
          ? `${t('Sets')}: ${selectedExpansions.length} ${t('selected')}`
          : t('No sets selected');

    const toggleSet = useCallback(
        (expansion, isSelected) => {
            const exists = selectedExpansions.some((entry) => entry.value === expansion.value);
            const shouldAdd = isSelected ?? !exists;
            const nextValues = shouldAdd
                ? exists
                    ? selectedExpansions
                    : [...selectedExpansions, expansion]
                : selectedExpansions.filter((entry) => entry.value !== expansion.value);

            onChange(nextValues);
        },
        [onChange, selectedExpansions]
    );

    const selectAllSets = useCallback(() => {
        const shown = new Set(filteredExpansions.map((expansion) => expansion.value));
        onChange(
            expansions.filter(
                (expansion) => shown.has(expansion.value) || isSetSelected(expansion.value)
            )
        );
    }, [expansions, filteredExpansions, isSetSelected, onChange]);

    const clearAllSets = useCallback(() => {
        onChange([]);
    }, [onChange]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        requestAnimationFrame(() => {
            searchRef.current?.focus();
        });
    }, [isOpen]);

    return (
        <div>
            {label && (
                <span className='mb-1 block text-sm text-ink-dim max-sm:sr-only'>{label}</span>
            )}
            <Popover
                id={panelId}
                isOpen={isOpen}
                placement='bottom'
                shouldFlip
                onOpenChange={setIsOpen}
            >
                <Popover.Trigger className='w-full'>
                    <Button
                        ref={triggerRef}
                        aria-controls={panelId}
                        aria-expanded={isOpen}
                        className='w-full justify-between'
                        variant='tertiary'
                    >
                        <span className='truncate text-left'>{triggerLabel}</span>
                        <Icon
                            className='text-ink-faint'
                            icon={isOpen ? faChevronUp : faChevronDown}
                        />
                    </Button>
                </Popover.Trigger>
                <Popover.Content className='w-[min(520px,calc(100vw-3rem))] max-w-full p-2'>
                    <Popover.Dialog>
                        <div className='mb-2 flex items-center gap-2'>
                            <Input
                                ref={searchRef}
                                aria-label={t('Search sets')}
                                className='flex-1'
                                placeholder={t('Search sets')}
                                size='sm'
                                value={search}
                                variant='tertiary'
                                onChange={(event) => setSearch(event.target.value)}
                            />
                            <Button
                                aria-label={t('Close')}
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                onPress={() => setIsOpen(false)}
                            >
                                <Icon icon={faXmark} />
                            </Button>
                        </div>

                        <div className='max-h-56 space-y-1 overflow-y-auto pr-1'>
                            {filteredExpansions.map((expansion) => {
                                const expansionLabel =
                                    expansion.label || expansion.name || expansion.value;
                                const checked = isSetSelected(expansion.value);

                                return (
                                    <button
                                        key={expansion.value}
                                        type='button'
                                        aria-pressed={checked}
                                        className={`block w-full rounded-sm px-2 py-1.5 text-left text-sm transition-colors ${
                                            checked
                                                ? 'bg-action-wash text-ink'
                                                : 'text-ink-dim hover:bg-quiet'
                                        }`}
                                        onClick={() => toggleSet(expansion, !checked)}
                                    >
                                        {expansionLabel}
                                    </button>
                                );
                            })}
                        </div>

                        <div className='mt-2 border-t border-gold-hair pt-2'>
                            <div className='mt-2 flex items-center justify-between gap-2'>
                                <Button size='sm' variant='tertiary' onPress={selectAllSets}>
                                    {t('Select all')}
                                </Button>
                                <Button size='sm' variant='tertiary' onPress={clearAllSets}>
                                    {t('Clear all')}
                                </Button>
                            </div>
                        </div>
                    </Popover.Dialog>
                </Popover.Content>
            </Popover>
        </div>
    );
};

export default DeckSetFilter;
