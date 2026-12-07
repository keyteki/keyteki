import React, { useEffect, useState } from 'react';
import { Button } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight, faPause, faPlay } from '@fortawesome/free-solid-svg-icons';

import BannerSlide from './BannerSlide';
import { bannerImageUrl } from './banners';
import { useGetBannersQuery } from '../../redux/api';
import { useBrowserReducedMotion } from '../../motion';

const RotateInterval = 8000;
const RefreshInterval = 5 * 60 * 1000;

const isKeyboardFocus = (element) => {
    try {
        return element.matches(':focus-visible');
    } catch {
        return true;
    }
};

const LobbyBanners = () => {
    const { t } = useTranslation();
    const { data } = useGetBannersQuery(undefined, { pollingInterval: RefreshInterval });
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [brokenImages, setBrokenImages] = useState([]);
    const reducedMotion = useBrowserReducedMotion();

    // Replacing or deleting a banner drops its image at once, but this list can be minutes old
    const banners = (data?.banners ?? []).filter((banner) => !brokenImages.includes(banner.image));
    const count = banners.length;
    const rotating = count > 1 && !paused && !hovered && !focused && !reducedMotion;

    useEffect(() => {
        if (!rotating) {
            return;
        }

        const timer = setInterval(() => setIndex((i) => (i + 1) % count), RotateInterval);

        return () => clearInterval(timer);
    }, [rotating, count]);

    if (count === 0) {
        return null;
    }

    const current = index % count;
    const banner = banners[current];
    const step = (offset) => setIndex((current + offset + count) % count);

    return (
        <section
            aria-roledescription='carousel'
            aria-label={t('Community events')}
            onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
            onPointerLeave={(event) => event.pointerType === 'mouse' && setHovered(false)}
            onFocus={(event) => {
                if (isKeyboardFocus(event.target)) {
                    setFocused(true);
                }
            }}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                    setFocused(false);
                }
            }}
        >
            <div
                role='group'
                aria-roledescription='slide'
                aria-label={t('{{current}} of {{count}}', { current: current + 1, count })}
                aria-live={rotating ? 'off' : 'polite'}
            >
                <BannerSlide
                    banner={banner}
                    imageUrl={bannerImageUrl(banner.image)}
                    onImageError={() =>
                        setBrokenImages((images) =>
                            images.includes(banner.image) ? images : [...images, banner.image]
                        )
                    }
                >
                    {count > 1 && (
                        <div className='absolute bottom-1 right-1 flex items-center gap-0.5 rounded-md bg-black/70 px-1'>
                            <Button
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                className='text-white'
                                aria-label={t('Previous event')}
                                onPress={() => step(-1)}
                            >
                                <FontAwesomeIcon icon={faChevronLeft} />
                            </Button>
                            <span className='text-xs tabular-nums text-white'>
                                {current + 1} / {count}
                            </span>
                            <Button
                                isIconOnly
                                size='sm'
                                variant='ghost'
                                className='text-white'
                                aria-label={t('Next event')}
                                onPress={() => step(1)}
                            >
                                <FontAwesomeIcon icon={faChevronRight} />
                            </Button>
                            {!reducedMotion && (
                                <Button
                                    isIconOnly
                                    size='sm'
                                    variant='ghost'
                                    className='text-white'
                                    aria-label={paused ? t('Start rotating') : t('Stop rotating')}
                                    onPress={() => setPaused(!paused)}
                                >
                                    <FontAwesomeIcon icon={paused ? faPlay : faPause} />
                                </Button>
                            )}
                        </div>
                    )}
                </BannerSlide>
            </div>
        </section>
    );
};

export default LobbyBanners;
