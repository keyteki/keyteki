import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Button } from '@heroui/react';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';

import Icon from '../Components/Icon';
import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import Notice from '../Components/Site/Notice';
import SelectField from '../Components/Site/SelectField';
import LoadingSpinner from '../Components/Site/LoadingSpinner';
import MonthlyStats from '../Components/Stats/MonthlyStats';
import { useGetMonthlyStatsQuery } from '../redux/api';

const Stats = () => {
    const { t, i18n } = useTranslation();
    const user = useSelector((state) => state.account.user);
    // Undefined asks the server for the latest month with games
    const [month, setMonth] = useState(undefined);
    const { data, error, isFetching } = useGetMonthlyStatsQuery(month, { skip: !user });

    if (!user) {
        return (
            <Page size='narrow'>
                <Frame title={t('Your Stats')}>
                    <Notice kind='warning'>
                        {t('You need to be logged in to view your stats')}
                    </Notice>
                </Frame>
            </Page>
        );
    }

    const months = data?.months || [];
    const shownMonth = data?.month;
    const index = months.indexOf(shownMonth);
    // Months are newest first
    const newer = index > 0 ? months[index - 1] : undefined;
    const older = index >= 0 && index < months.length - 1 ? months[index + 1] : undefined;

    const monthName = (value) =>
        new Intl.DateTimeFormat(i18n.language, {
            timeZone: 'UTC',
            month: 'long',
            year: 'numeric'
        }).format(new Date(`${value}-01T00:00:00Z`));

    let content;
    if (error) {
        content = (
            <Notice kind='error'>
                {error.data?.message || t('Your stats could not be loaded.')}
            </Notice>
        );
    } else if (!data) {
        content = <LoadingSpinner />;
    } else if (!shownMonth) {
        content = (
            <p className='py-10 text-center text-sm text-ink-dim'>
                {t('Your stats will appear here once you have finished a game.')}
            </p>
        );
    } else {
        content = <MonthlyStats month={shownMonth} stats={data.stats} />;
    }

    const monthPicker = months.length > 0 && (
        <div className='flex items-center gap-1'>
            <Button
                aria-label={t('Older month')}
                isDisabled={!older || isFetching}
                isIconOnly
                size='sm'
                variant='ghost'
                onPress={() => setMonth(older)}
            >
                <Icon icon={faChevronLeft} />
            </Button>
            <SelectField
                aria-label={t('Month')}
                className='w-44'
                value={shownMonth}
                onChange={(value) => value && setMonth(value)}
                items={months.map((value) => ({ id: value, label: monthName(value) }))}
            />
            <Button
                aria-label={t('Newer month')}
                isDisabled={!newer || isFetching}
                isIconOnly
                size='sm'
                variant='ghost'
                onPress={() => setMonth(newer)}
            >
                <Icon icon={faChevronRight} />
            </Button>
        </div>
    );

    return (
        <Page>
            <Frame title={t('Your Stats')} actions={monthPicker}>
                <div className={isFetching ? 'opacity-60 transition-opacity' : undefined}>
                    {content}
                </div>
            </Frame>
        </Page>
    );
};

export default Stats;
