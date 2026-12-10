/*eslint no-console:0 */
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { FabricImage, StaticCanvas } = require('./fabric');
const KeyForgeHalfSizeBuild = require('./KeyForgeHalfSizeBuild');

class KeyforgeImageSource {
    async fetchImage(card, imageUrl, imagePath) {
        try {
            const response = await fetch(imageUrl);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status} ${response.statusText}`);
            }

            const buffer = Buffer.from(await response.arrayBuffer());
            await fs.promises.writeFile(imagePath, buffer);
            console.log('Downloaded image for ' + card.name + ' from ' + imageUrl);

            return true;
        } catch (err) {
            console.log(`Error converting image for ${card.name}: ${err}`);

            return false;
        }
    }

    getHalfSizeBuilder() {
        return KeyForgeHalfSizeBuild;
    }

    async buildGigantics(id, language, imageLangDir, imgPath) {
        const canvas = new StaticCanvas(undefined, {
            width: 300,
            height: 420,
            renderOnAddRemove: false
        });
        const [bottom, top] = await Promise.all([
            FabricImage.fromURL(`file://${path.join(imageLangDir, id + '.png')}`),
            FabricImage.fromURL(`file://${path.join(imageLangDir, id + '2.png')}`)
        ]);
        for (const [half, y] of [
            [top, 210],
            [bottom, 420]
        ]) {
            half.rotate(-90);
            half.scaleToWidth(300);
            half.set({ top: y, left: 0 });
            canvas.add(half);
        }
        canvas.renderAll();

        await pipeline(canvas.createPNGStream(), fs.createWriteStream(imgPath));
        await canvas.dispose();
        console.log(`Built gigantic image for ${id} in ${language}`);
    }
}

module.exports = KeyforgeImageSource;
