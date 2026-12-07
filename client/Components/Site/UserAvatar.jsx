import React from 'react';
import { Avatar } from '@heroui/react';

const UserAvatar = ({ username, avatar, size, className, style }) => {
    const src = avatar ? `/img/avatar/${avatar}.png` : undefined;

    return (
        <Avatar size={size} className={className} style={style}>
            {src && <Avatar.Image src={src} alt='' />}
            <Avatar.Fallback>{(username || '?').charAt(0).toUpperCase()}</Avatar.Fallback>
        </Avatar>
    );
};

export default UserAvatar;
