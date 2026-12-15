import React, { useState } from 'react';
import { Button, Popover } from '@heroui/react';
import classNames from 'classnames';
import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import { TagDot } from './DeckTag';

const DeckTagFilter = ({ tags, selectedTagIds, onChange, label, t }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selectedTags = tags.filter((tag) => selectedTagIds.includes(tag.id));
    const triggerLabel =
        selectedTags.length === 0
            ? t('All tags')
            : selectedTags.length === 1
              ? selectedTags[0].name
              : t('Any of {{count}} tags', { count: selectedTags.length });

    const toggleTag = (tagId) =>
        onChange(
            selectedTagIds.includes(tagId)
                ? selectedTagIds.filter((id) => id !== tagId)
                : [...selectedTagIds, tagId]
        );

    return (
        <div>
            {label && (
                <span className='mb-1 block text-sm text-ink-dim max-sm:sr-only'>{label}</span>
            )}
            <Popover isOpen={isOpen} placement='bottom' shouldFlip onOpenChange={setIsOpen}>
                <Popover.Trigger className='w-full'>
                    <Button
                        aria-expanded={isOpen}
                        className='w-full justify-between'
                        variant='tertiary'
                    >
                        <span className='flex min-w-0 items-center gap-1.5'>
                            {selectedTags.length === 1 && (
                                <TagDot colour={selectedTags[0].colour} />
                            )}
                            <span className='truncate text-left'>{triggerLabel}</span>
                        </span>
                        <Icon
                            className='text-ink-faint'
                            icon={isOpen ? faChevronUp : faChevronDown}
                        />
                    </Button>
                </Popover.Trigger>
                <Popover.Content className='w-64 max-w-full p-2'>
                    <Popover.Dialog>
                        <div className='max-h-56 space-y-1 overflow-y-auto pr-1'>
                            {tags.map((tag) => {
                                const checked = selectedTagIds.includes(tag.id);

                                return (
                                    <button
                                        key={tag.id}
                                        type='button'
                                        aria-pressed={checked}
                                        className={classNames(
                                            'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors',
                                            checked
                                                ? 'bg-action-wash text-ink'
                                                : 'text-ink-dim hover:bg-quiet'
                                        )}
                                        onClick={() => toggleTag(tag.id)}
                                    >
                                        <TagDot colour={tag.colour} />
                                        <span className='truncate'>{tag.name}</span>
                                    </button>
                                );
                            })}
                        </div>
                        {selectedTagIds.length > 0 && (
                            <div className='mt-2 border-t border-gold-hair pt-2'>
                                <Button size='sm' variant='tertiary' onPress={() => onChange([])}>
                                    {t('Clear all')}
                                </Button>
                            </div>
                        )}
                    </Popover.Dialog>
                </Popover.Content>
            </Popover>
        </div>
    );
};

export default DeckTagFilter;
