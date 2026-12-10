import React, { useState } from 'react';
import { Button } from '@heroui/react';
import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import SectionRail from '../Components/Site/SectionRail';
import Group from '../Components/Site/Group';
import SettingSwitch from '../Components/Site/SettingSwitch';
import SettingRow from '../Components/Site/SettingRow';
import Field from '../Components/Site/Field';
import SelectField from '../Components/Site/SelectField';
import RadioField, { RadioOption, tileClassName } from '../Components/Site/RadioField';
import Notice from '../Components/Site/Notice';
import Tag from '../Components/Site/Tag';
import SaveBar from '../Components/Site/SaveBar';
import ConfirmDialog from '../Components/Site/ConfirmDialog';
import GameActionButton from '../Components/Site/GameActionButton';
import Pager from '../Components/Site/Pager';
import UserAvatar from '../Components/Site/UserAvatar';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import TurnTrack from '../Components/Site/TurnTrack';
import Gem from '../Components/Site/Gem';

const sections = [
    { key: 'account', label: 'Account', path: '/dev/site' },
    { key: 'gameplay', label: 'Gameplay', path: '/dev/site', mark: 'Unsaved changes' },
    { key: 'appearance', label: 'Appearance', path: '/dev/site' },
    { key: 'integrations', label: 'Integrations', path: '/dev/site' }
];

const SiteSamples = () => {
    const [settings, setSettings] = useState({ order: true, confirm: false });
    const [size, setSize] = useState('normal');
    const [page, setPage] = useState(3);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const dirty = !settings.order || settings.confirm;

    return (
        <div className='site-bg min-h-full'>
            <Page>
                <SectionRail label='Profile sections' items={sections} current='gameplay' />
                <Frame
                    title='Gameplay'
                    description='How games run for you: prompts, timers and when the game stops to ask.'
                    actions={<Button variant='tertiary'>Reset</Button>}
                    footer={
                        <SaveBar
                            isDirty={dirty}
                            onDiscard={() => setSettings({ order: true, confirm: false })}
                        />
                    }
                >
                    <Group
                        title='Interaction'
                        description='When the game stops to ask you something.'
                    >
                        <SettingSwitch
                            label='Prompt to order simultaneous abilities'
                            hint='Choose the order when several abilities trigger at once.'
                            isSelected={settings.order}
                            onValueChange={(order) => setSettings({ ...settings, order })}
                        />
                        <SettingSwitch
                            label='Show a prompt when initiating 1-click abilities'
                            isSelected={settings.confirm}
                            onValueChange={(confirm) => setSettings({ ...settings, confirm })}
                        />
                        <SettingRow
                            label='Language'
                            hint='Used for menus and the game log.'
                            control={
                                <SelectField
                                    aria-label='Language'
                                    className='w-40'
                                    value='en'
                                    onChange={() => {}}
                                    items={[
                                        { id: 'en', label: 'English' },
                                        { id: 'de', label: 'Deutsch' }
                                    ]}
                                />
                            }
                        />
                    </Group>
                    <Group title='Card size'>
                        <RadioField
                            aria-label='Card size'
                            value={size}
                            onChange={setSize}
                            orientation='horizontal'
                        >
                            {['small', 'normal', 'large'].map((value) => (
                                <RadioOption
                                    key={value}
                                    value={value}
                                    className={`${tileClassName} max-w-28`}
                                >
                                    {value}
                                </RadioOption>
                            ))}
                        </RadioField>
                    </Group>
                    <Group title='Fields and notices'>
                        <div className='flex flex-col gap-4'>
                            <Field label='Username' placeholder='Your name on the site' />
                            <Field
                                label='Email'
                                value='not-an-email'
                                onValueChange={() => {}}
                                errorMessage='Enter a valid email address'
                            />
                            <Notice>These also apply in games already running.</Notice>
                            <Notice kind='warning'>
                                Your deck has cards from an unreleased set.
                            </Notice>
                            <Notice kind='error'>The server could not save your settings.</Notice>
                        </div>
                    </Group>
                    <Group title='Buttons, tags and the rest'>
                        <div className='flex flex-wrap items-center gap-3'>
                            <Button variant='primary'>Save</Button>
                            <Button variant='tertiary'>Cancel</Button>
                            <Button variant='ghost' className='text-danger'>
                                Remove
                            </Button>
                            <Button variant='danger' onPress={() => setConfirmOpen(true)}>
                                Delete deck
                            </Button>
                            <GameActionButton>Brobnar</GameActionButton>
                            <GameActionButton quiet>Pass</GameActionButton>
                            <Tag>Alliance</Tag>
                            <Tag tone='warning'>Has errors</Tag>
                            <Tag tone='danger'>Banned</Tag>
                            <UserAvatar username='test0' />
                            <Gem size={16} label='Æmber' />
                        </div>
                        <Pager page={page} total={12} onChange={setPage} className='mt-4' />
                        <div className='mt-4 h-20'>
                            <LoadingSpinner />
                        </div>
                    </Group>
                </Frame>
                <Frame title='Turn track'>
                    <div className='bg-panel/95' data-board-surface>
                        <TurnTrack phase='house' />
                    </div>
                </Frame>
            </Page>
            <ConfirmDialog
                isOpen={confirmOpen}
                onOpenChange={setConfirmOpen}
                message='This deck will be deleted. Its record stays with your games.'
                isDestructive
                okLabel='Delete'
                cancelLabel='Keep'
            />
        </div>
    );
};

export default SiteSamples;
