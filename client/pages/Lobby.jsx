import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { Carousel } from 'react-responsive-carousel';

import News from '../Components/News/News';
import Frame from '../Components/Site/Frame';
import Notice from '../Components/Site/Notice';
import Page from '../Components/Site/Page';
import LobbyChat from '../Components/Lobby/LobbyChat';
import { lobbySendMessage } from '../redux/socketActions';
import { useGetNewsQuery, useRemoveLobbyMessageMutation } from '../redux/api';
import { lobbyActions } from '../redux/slices/lobbySlice';
import { getMessageWithLinks } from '../util';

import 'react-responsive-carousel/lib/styles/carousel.min.css';

const banners = [
    {
        img: 'banner/mwkfco26BannerTCO.jpg',
        link: 'https://bestmidwestkeyforgeevents.com'
    }
];

const Lobby = () => {
    const dispatch = useDispatch();
    const { t } = useTranslation();
    const bannerNotice = useSelector((state) => state.lobby.bannerNotice);
    const lobbyError = useSelector((state) => state.lobby.lobbyError);
    const messages = useSelector((state) => state.lobby.messages);
    const motd = useSelector((state) => state.lobby.motd);
    const users = useSelector((state) => state.lobby.users);
    const user = useSelector((state) => state.account.user);
    const { data: newsResponse, isError: newsError } = useGetNewsQuery({ limit: 10 });
    const [removeLobbyMessage] = useRemoveLobbyMessageMutation();
    const [activeBanner, setActiveBanner] = useState(0);

    useEffect(() => {
        if (!lobbyError) {
            return;
        }

        toast.danger(t('New users are limited from chatting in the lobby, try again later'));

        const timeout = setTimeout(() => dispatch(lobbyActions.clearChatStatus()), 5000);

        return () => clearTimeout(timeout);
    }, [dispatch, lobbyError, t]);

    const onlineNames = Array.from(
        new Map(
            (users || [])
                .filter((onlineUser) => !!onlineUser?.name)
                .map((onlineUser) => [onlineUser.name.toLowerCase(), onlineUser.name])
        ).values()
    );

    const notices = [
        motd?.message && (
            <Notice key='motd' kind={motd.motdType} isBoxed>
                {getMessageWithLinks(motd.message)}
            </Notice>
        ),
        bannerNotice && (
            <Notice key='banner' kind='warning' isBoxed>
                {bannerNotice}
            </Notice>
        )
    ].filter(Boolean);

    return (
        <Page size='wide' className='h-full max-w-260 max-sm:gap-3'>
            {banners.length > 0 && (
                <div className='relative'>
                    <Carousel
                        autoPlay
                        infiniteLoop
                        showArrows={false}
                        showThumbs={false}
                        showIndicators={false}
                        showStatus={false}
                        interval={7500}
                        onChange={setActiveBanner}
                    >
                        {banners.map((banner) => (
                            <a
                                key={banner.img}
                                target='_blank'
                                rel='noreferrer'
                                href={banner.link || '#'}
                                className='block border border-gold-line leading-none'
                            >
                                <img
                                    src={banner.img}
                                    alt={t('Community banner')}
                                    className='block h-auto w-full'
                                />
                            </a>
                        ))}
                    </Carousel>
                    {banners.length > 1 && (
                        <span className='pointer-events-none absolute right-2 top-2 bg-panel px-2 py-0.5 text-xs text-ink-dim'>
                            {activeBanner + 1} / {banners.length}
                        </span>
                    )}
                </div>
            )}
            {notices.length > 0 && <div className='flex flex-col gap-3'>{notices}</div>}
            {newsError ? (
                <Notice kind='error' isBoxed>
                    {t("The news couldn't be loaded.")}
                </Notice>
            ) : (
                newsResponse && <News news={newsResponse.news || []} />
            )}
            <Frame
                title={t('Lobby')}
                description={
                    users.length === 1
                        ? t('1 person online')
                        : t('{{count}} people online', { count: users.length })
                }
                className='min-h-64 flex-1 sm:min-h-88 lg:min-h-96'
                bodyClassName='min-h-0'
            >
                <LobbyChat
                    messages={messages}
                    username={user?.username}
                    isModerator={user?.permissions?.canModerateChat}
                    onlineNames={onlineNames}
                    onSendMessage={(message) => dispatch(lobbySendMessage('lobbychat', message))}
                    onRemoveMessageClick={(messageId) => removeLobbyMessage(messageId)}
                />
            </Frame>
        </Page>
    );
};

Lobby.displayName = 'Lobby';

export default Lobby;
