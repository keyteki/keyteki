import moment from 'moment';

// Keep in step with server/api/banners.js
export const BannerWidth = 1800;
export const BannerHeight = 300;
export const MaxBannerBytes = 1024 * 1024;
export const MaxBannerTitleLength = 100;
export const MaxBannerUrlLength = 500;

export const bannerImageUrl = (token) => `/api/banners/images/${token}`;

export function toDateInput(timestamp) {
    return timestamp ? moment.utc(timestamp).format('YYYY-MM-DD') : '';
}

export function startOfDay(dateInput) {
    return moment.utc(dateInput, 'YYYY-MM-DD', true).toISOString();
}

export function endOfDay(dateInput) {
    return moment.utc(dateInput, 'YYYY-MM-DD', true).add(1, 'day').toISOString();
}

export function bannerStatus(banner, now = new Date()) {
    if (new Date(banner.showUntil) <= now) {
        return 'Expired';
    }

    if (!banner.image) {
        return 'No image';
    }

    return new Date(banner.showFrom) > now ? 'Scheduled' : 'Live';
}
