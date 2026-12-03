import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import NavDropdown from './NavDropdown';
import UserAvatar from '../Site/UserAvatar';

const themeOf = () =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

const setTheme = (theme) => {
    if (typeof window.setAppTheme === 'function') {
        window.setAppTheme(theme);
        return;
    }

    const html = document.documentElement;
    html.classList.remove('light', 'dark');
    html.classList.add(theme);
    html.setAttribute('data-theme', theme);
    window.localStorage.setItem('keyteki-theme', theme);
};

const ProfileDropdown = ({ menu, user }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const [theme, setThemeState] = useState(themeOf);

    useEffect(() => {
        const observer = new MutationObserver(() => setThemeState(themeOf()));
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'data-theme']
        });

        return () => observer.disconnect();
    }, []);

    if (!user) {
        return null;
    }

    const themeLabel = t(theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');

    return (
        <NavDropdown
            triggerLabel={t('Profile')}
            trigger={
                <UserAvatar
                    username={user.username}
                    avatar={user.avatar}
                    size='sm'
                    className='ring-2 ring-edge'
                />
            }
            items={[
                { key: '__theme', label: themeLabel },
                ...menu.map((item) => ({
                    key: item.path,
                    label: t(item.title),
                    isCurrent: location.pathname === item.path
                }))
            ]}
            onAction={(key) =>
                key === '__theme' ? setTheme(theme === 'light' ? 'dark' : 'light') : navigate(key)
            }
        />
    );
};

export default ProfileDropdown;
