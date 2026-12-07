// Keep in step with server/api/backgrounds.js
export const MaxBackgroundBytes = 2 * 1024 * 1024;
const MaxBackgroundDimension = 4096;
const CoverWidth = 1920;
const CoverHeight = 1080;

export const AcceptedImageFiles = 'image/png,image/jpeg,image/webp,image/gif,image/avif';

export class BackgroundError extends Error {}

const toBlob = (canvas, type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));

async function encodeCanvas(canvas) {
    let blob = await toBlob(canvas, 'image/webp');
    // Browsers that can't encode WebP fall back to PNG, which is much larger than JPEG for a photo
    if (!blob || blob.type !== 'image/webp') {
        blob = await toBlob(canvas, 'image/jpeg');
    }

    if (!blob) {
        throw new BackgroundError('That image could not be converted.');
    }

    return blob;
}

export async function prepareBackground(file) {
    let bitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        throw new BackgroundError('That file could not be read. Try a PNG, JPEG or WebP image.');
    }

    const scale = Math.min(
        1,
        Math.max(CoverWidth / bitmap.width, CoverHeight / bitmap.height),
        MaxBackgroundDimension / bitmap.width,
        MaxBackgroundDimension / bitmap.height
    );

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await encodeCanvas(canvas);

    if (blob.size > MaxBackgroundBytes) {
        throw new BackgroundError('That image is too large, even after resizing.');
    }

    return blob;
}
