import { faEye, faEyeSlash, faSearch } from '@fortawesome/free-solid-svg-icons';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import Icon from '../../Icon';
import Button from '../../Site/Button';
import Dialog from '../../Site/Dialog';
import Field from '../../Site/Field';

export const searchFrom = 10;

export const findSpectators = (spectators, search) => {
    const wanted = search.trim().toLowerCase();
    return wanted
        ? spectators.filter((spectator) => spectator.name?.toLowerCase().includes(wanted))
        : spectators;
};

export const useSpectatorPreview = (spectators) => {
    const { t } = useTranslation();
    const names = spectators.map((spectator) => spectator.name);
    if (names.length === 0) {
        return t('No one is watching');
    }
    if (names.length <= 2) {
        return names.join(', ');
    }
    return t('{{first}}, {{second}} and {{count}} more', {
        first: names[0],
        second: names[1],
        count: names.length - 2
    });
};

export const SpectatorList = ({ spectators }) => {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const shown = findSpectators(spectators, search);

    return (
        <div className='flex min-h-0 flex-1 flex-col gap-1.5 text-sm'>
            {spectators.length >= searchFrom && (
                <Field
                    aria-label={t('Find a spectator')}
                    placeholder={t('Find a spectator')}
                    type='search'
                    value={search}
                    onValueChange={setSearch}
                    startContent={<Icon icon={faSearch} className='text-ink-faint' />}
                />
            )}
            {spectators.length === 0 ? (
                <span className='text-ink-dim'>{t('No one is watching')}</span>
            ) : shown.length === 0 ? (
                <span className='text-ink-dim'>{t('No spectator by that name')}</span>
            ) : (
                <ul
                    data-spectator-list=''
                    className={classNames('flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto')}
                >
                    {shown.map((spectator) => (
                        <li
                            key={spectator.id ?? spectator.name}
                            className='shrink-0 truncate py-0.5 text-ink'
                        >
                            {spectator.name}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export const SpectatorDialog = ({ isOpen, onOpenChange, spectators, muted, onToggleMute }) => {
    const { t } = useTranslation();
    return (
        <Dialog
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            title={t('Spectators ({{count}})', { count: spectators.length })}
            size='sm'
            className='max-h-[75dvh] sm:max-h-[70vh]'
            bodyClassName='flex min-h-0 flex-col gap-3 pb-4'
        >
            {onToggleMute && (
                <div>
                    <Button
                        size='sm'
                        variant='tertiary'
                        title={muted ? t('Spectators cannot chat') : t('Spectators can chat')}
                        onPress={onToggleMute}
                    >
                        <Icon icon={muted ? faEyeSlash : faEye} />
                        {muted ? t('Unmute spectators') : t('Mute spectators')}
                    </Button>
                </div>
            )}
            <SpectatorList spectators={spectators} />
        </Dialog>
    );
};
