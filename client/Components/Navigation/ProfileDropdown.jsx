import React, { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import NavDropdown from './NavDropdown';
import UserAvatar from '../Site/UserAvatar';
import { getTheme, setThemePreference, subscribeToTheme } from '../../theme';

const ProfileDropdown = ({ menu, user }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const theme = useSyncExternalStore(subscribeToTheme, getTheme);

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
                    isCurrent:
                        location.pathname === item.path ||
                        location.pathname.startsWith(`${item.path}/`)
                }))
            ]}
            onAction={(key) =>
                key === '__theme'
                    ? setThemePreference(theme === 'light' ? 'dark' : 'light')
                    : navigate(key)
            }
        />
    );
};

export default ProfileDropdown;
