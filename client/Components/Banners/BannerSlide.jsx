import React from 'react';

const BannerSlide = ({ banner, imageUrl, onImageError, children }) => {
    const image = (
        <img
            src={imageUrl}
            alt={banner.title}
            onError={onImageError}
            className='block aspect-6/1 w-full object-cover'
        />
    );

    return (
        <div className='relative w-full overflow-hidden border border-gold-line leading-none'>
            {banner.linkUrl ? (
                <a
                    href={banner.linkUrl}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='block'
                >
                    {image}
                </a>
            ) : (
                image
            )}
            {children}
        </div>
    );
};

export default BannerSlide;
