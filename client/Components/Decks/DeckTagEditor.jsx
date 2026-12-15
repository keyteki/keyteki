import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, Popover, toast } from '@heroui/react';
import classNames from 'classnames';
import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Icon';
import DeckTag, { TagColours, TagDot } from './DeckTag';
import {
    useAddDeckTagMutation,
    useGetDeckTagsQuery,
    useRemoveDeckTagMutation,
    useSetDeckTagColourMutation
} from '../../redux/api';

const MaxTagNameLength = 24;
const MaxTagsPerDeck = 10;

const ColourNames = {
    red: 'Red',
    orange: 'Orange',
    yellow: 'Yellow',
    green: 'Green',
    teal: 'Teal',
    blue: 'Blue',
    purple: 'Purple',
    pink: 'Pink'
};

const DeckTagMenu = ({ deck, tag, isBusy, run }) => {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [removeDeckTag] = useRemoveDeckTagMutation();
    const [setDeckTagColour] = useSetDeckTagColourMutation();

    return (
        <Popover isOpen={isOpen} onOpenChange={setIsOpen} placement='bottom start'>
            <Popover.Trigger
                aria-label={t('Edit tag {{name}}', { name: tag.name })}
                className='max-w-full cursor-pointer hover:[&>span]:border-gold-line'
            >
                <DeckTag tag={tag} className='py-0.5 text-sm' />
            </Popover.Trigger>
            <Popover.Content className='p-2'>
                <Popover.Dialog className='flex flex-col gap-2'>
                    <div
                        className='grid grid-cols-4 gap-1'
                        role='group'
                        aria-label={t('Tag colour')}
                    >
                        {Object.keys(TagColours).map((colour) => (
                            <button
                                key={colour}
                                type='button'
                                disabled={isBusy}
                                aria-label={t(ColourNames[colour])}
                                aria-pressed={tag.colour === colour}
                                title={t(ColourNames[colour])}
                                className={classNames(
                                    'flex size-8 items-center justify-center rounded-sm hover:bg-quiet disabled:opacity-60',
                                    { 'ring-1 ring-gold': tag.colour === colour }
                                )}
                                onClick={() =>
                                    run(() => setDeckTagColour({ tagId: tag.id, colour }))
                                }
                            >
                                <TagDot colour={colour} className='size-4' />
                            </button>
                        ))}
                    </div>
                    <Button
                        size='sm'
                        variant='ghost'
                        className='text-danger'
                        isDisabled={isBusy}
                        onPress={() => {
                            setIsOpen(false);
                            run(() => removeDeckTag({ deckId: deck.id, tagId: tag.id }));
                        }}
                    >
                        <Icon icon={faXmark} />
                        {t('Remove from deck')}
                    </Button>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
};

const AddDeckTag = ({ deck, isBusy, run }) => {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [name, setName] = useState('');
    const { data } = useGetDeckTagsQuery();
    const [addDeckTag] = useAddDeckTagMutation();

    const trimmed = name.trim();
    const query = trimmed.toLowerCase();
    const userTags = data?.tags ?? [];
    const onDeck = new Set((deck.tags ?? []).map((tag) => tag.id));
    const matches = userTags.filter(
        (tag) => !onDeck.has(tag.id) && tag.name.toLowerCase().includes(query)
    );
    const exists = userTags.some((tag) => tag.name.toLowerCase() === query);

    const add = async (tagName) => {
        if (!tagName.trim()) {
            return;
        }

        if (await run(() => addDeckTag({ deckId: deck.id, name: tagName.trim() }))) {
            setName('');
            setIsOpen(false);
        }
    };

    return (
        <Popover isOpen={isOpen} onOpenChange={setIsOpen} placement='bottom start'>
            <Popover.Trigger>
                <Button size='sm' variant='ghost' className='h-7 text-ink-dim'>
                    <Icon icon={faPlus} />
                    {t('Tag')}
                </Button>
            </Popover.Trigger>
            <Popover.Content className='w-64 p-2'>
                <Popover.Dialog className='flex flex-col gap-2'>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            add(trimmed);
                        }}
                    >
                        <Input
                            autoFocus
                            aria-label={t('Tag name')}
                            placeholder={t('Find or create a tag')}
                            maxLength={MaxTagNameLength}
                            size='sm'
                            variant='tertiary'
                            className='w-full'
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                        />
                    </form>
                    <div className='flex max-h-56 flex-col gap-0.5 overflow-y-auto'>
                        {matches.map((tag) => (
                            <button
                                key={tag.id}
                                type='button'
                                disabled={isBusy}
                                className='flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-ink-dim hover:bg-quiet'
                                onClick={() => add(tag.name)}
                            >
                                <TagDot colour={tag.colour} />
                                <span className='truncate'>{tag.name}</span>
                            </button>
                        ))}
                        {trimmed && !exists && (
                            <button
                                type='button'
                                disabled={isBusy}
                                className='flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-ink hover:bg-quiet'
                                onClick={() => add(trimmed)}
                            >
                                <Icon icon={faPlus} className='text-ink-faint' />
                                <span className='truncate'>
                                    {t('Create "{{name}}"', { name: trimmed })}
                                </span>
                            </button>
                        )}
                    </div>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
};

const DeckTagEditor = ({ deck }) => {
    const { t } = useTranslation();
    const tags = deck.tags ?? [];
    const [isBusy, setIsBusy] = useState(false);
    const busyRef = useRef(false);

    // One change at a time, so a response can't land after a later change's and undo it
    const run = async (startMutation) => {
        if (busyRef.current) {
            return false;
        }

        busyRef.current = true;
        setIsBusy(true);

        try {
            await startMutation().unwrap();

            return true;
        } catch (error) {
            toast.danger(error?.data?.message || t('Your tags were not saved'));

            return false;
        } finally {
            busyRef.current = false;
            setIsBusy(false);
        }
    };

    return (
        <div className='flex flex-wrap items-center gap-1.5'>
            {tags.map((tag) => (
                <DeckTagMenu key={tag.id} deck={deck} tag={tag} isBusy={isBusy} run={run} />
            ))}
            {tags.length < MaxTagsPerDeck && <AddDeckTag deck={deck} isBusy={isBusy} run={run} />}
        </div>
    );
};

export default DeckTagEditor;
