import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import Page from '../Components/Site/Page';
import Frame from '../Components/Site/Frame';
import SectionRail from '../Components/Site/SectionRail';
import { AdminSections } from '../menus';

const AdminPage = ({ section, title, description, actions, footer, bodyClassName, children }) => {
    const { t } = useTranslation();
    const permissions = useSelector((state) => state.account.user?.permissions);
    const items = AdminSections.filter((item) => permissions?.[item.permission]).map((item) => ({
        ...item,
        label: t(item.title)
    }));

    return (
        <Page size='wide' className='max-w-310'>
            <div>
                {items.length > 1 && (
                    <SectionRail label={t('Admin sections')} items={items} current={section} />
                )}
                <Frame
                    title={title}
                    description={description}
                    actions={actions}
                    footer={footer}
                    bodyClassName={bodyClassName}
                    className={items.length > 1 ? 'mt-4' : undefined}
                >
                    {children}
                </Frame>
            </div>
        </Page>
    );
};

export default AdminPage;
