import { ImageError, encodeCanvas, loadBitmap } from '../../imageEncoding';

// Keep in step with server/api/backgrounds.js
export const MaxBackgroundBytes = 2 * 1024 * 1024;
const MaxBackgroundDimension = 4096;
const CoverWidth = 1920;
const CoverHeight = 1080;

export async function prepareBackground(file) {
    const bitmap = await loadBitmap(file);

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
        throw new ImageError('That image is too large, even after resizing.');
    }

    return blob;
}
