const { pipeline } = require('stream/promises');
const { registerFont } = require('canvas');
const fs = require('fs');
const path = require('path');
const { FabricImage, FabricText, Shadow, StaticCanvas, util } = require('./fabric');

const loadImage = (url) => FabricImage.fromURL(url);
const loadAsset = (name) => loadImage(`file://${assetsPath}/${name}`);

const parameters = {
    action: { top: 0, height: 250, width: 297.5 },
    artifact: { top: 0, height: 250, width: 297.5 },
    creature: { top: 0, height: 490, width: 297.5 },
    ['token creature']: { top: 0, height: 490, width: 297.5 },
    ['the tide']: { top: 0, height: 490, width: 297.5 },
    creature1: { top: -5, height: 380, width: 417.5 },
    upgrade: { top: -140, height: 225, width: 297.5 },
    ['prophecy']: { top: 0, height: 490, width: 297.5 },
    ['archon power']: { top: 0, height: 490, width: 297.5 }
};
// The room each banner leaves for a name, between its icons
const actionNameWidth = 180;
const creatureNameWidth = 130;
const topNameWidth = 160;
const shadow = new Shadow({ color: 'Black', offsetX: 3, offsetY: 3, blur: 4 });
const smallShadow = new Shadow({ color: 'Black', offsetX: 1, offsetY: 1, blur: 1 });
const labelProps = {
    fill: '#fdfbfa',
    shadow: smallShadow,
    fontFamily: 'TeutonFett',
    textAlign: 'center',
    fontSize: 8,
    originX: 'center'
};
const statProps = {
    fill: '#fdfbfa',
    fontSize: 37.5,
    shadow,
    fontFamily: 'Bombardier',
    fontWeight: 800,
    textAlign: 'center',
    stroke: 'black',
    strokeWidth: 1,
    originX: 'center',
    originY: 'center'
};
const assetsPath = path.join(__dirname, './assets');

// Canvas picks the first font in a family that has the glyph, so the other scripts fall back from Teuton
for (const [file, family, weight] of [
    ['TeutonNormal-Bold.otf', 'TeutonFett', 'bold'],
    ['Bombardier.ttf', 'Bombardier', 'regular'],
    ['ZCOOL-Regular.ttf', 'TeutonFett', 'regular'],
    ['Kanit-Regular.ttf', 'TeutonFett', 'regular'],
    ['Kanit-Bold.ttf', 'TeutonFett', 'bold'],
    ['DoHyeon-Regular.ttf', 'TeutonFett', 'regular']
]) {
    registerFont(path.join(__dirname, 'fonts', file), { family, weight, style: 'normal' });
}

const buildHalfSize = async (card, imgPath, filename, language) => {
    if (!card.locale || !card.locale[language] || !card.locale[language].name) {
        console.warn(`Skipping half-size build for ${card.name || 'Unknown'}: missing ${language}`);
        return;
    }

    const localizedName = card.locale[language].name;
    const typeLabel = card.type === 'creature1' ? 'CREATURE' : card.type.toUpperCase();
    const art = await loadImage(imgPath);
    const split =
        card.type === 'creature1' ||
        card.type === 'creature2' ||
        card.text.includes('Play only with the other half');

    // The art is cropped to the card type's window before the frame goes over it
    const artWindow = new StaticCanvas(undefined, {
        width: parameters[card.type].width,
        height: parameters[card.type].height,
        renderOnAddRemove: false
    });
    if (split) {
        art.scaleToWidth(297.5);
    }
    art.set({ top: parameters[card.type].top, left: split ? 210 : 150, originX: 'center' });
    artWindow.add(art);
    artWindow.renderAll();

    const canvas = new StaticCanvas(undefined, {
        width: 300,
        height: 262.5,
        renderOnAddRemove: false
    });
    let framePath = `${card.house}_Frame`;
    if (card.type === 'upgrade') {
        framePath += '_b';
    } else if (card.type.includes('creature') || card.type === 'action') {
        framePath += '_c';
    }
    const frame = await loadAsset(`${framePath}.png`);
    frame.scaleToWidth(300);
    canvas.add(
        new FabricImage(artWindow.toCanvasElement(), {
            left: 150,
            top: card.type === 'upgrade' ? 19 : 0,
            originX: 'center'
        }),
        frame
    );

    switch (card.type) {
        case 'action': {
            const bar = await loadAsset(`${card.house}_Action.png`);
            bar.set({ originX: 'center', originY: 'center', top: 230, left: 150 });
            bar.scaleToWidth(265);
            canvas.add(
                bar,
                new FabricText(localizedName, {
                    fill: '#fdfbfa',
                    fontFamily: 'TeutonFett',
                    textAlign: 'center',
                    fontSize: fitNameSize(localizedName, actionNameWidth),
                    shadow,
                    originX: 'center',
                    originY: 'center',
                    left: 150,
                    top: 223.5,
                    angle: -6.5
                }),
                new FabricText(typeLabel, {
                    ...labelProps,
                    originY: 'center',
                    left: 150,
                    top: 247,
                    angle: -6.5
                })
            );
            break;
        }
        case 'creature':
        case 'creature1':
        case 'token creature': {
            const evilTwin = card.rarity === 'Evil Twin';
            const bar = await loadAsset(`${card.house}_${evilTwin ? 'eviltwin' : 'Creature'}.png`);
            bar.set({ originX: 'center', originY: 'center', top: evilTwin ? 224 : 230, left: 150 });
            bar.scaleToWidth(270);
            canvas.add(
                bar,
                getCircularText(localizedName, creatureNameWidth).set({
                    originX: 'center',
                    left: 150,
                    top: 200
                }),
                new FabricText(card.power ? card.power.toString() : '0', {
                    ...statProps,
                    left: 38,
                    top: 231.25
                }),
                new FabricText(card.armorTotal > 0 ? card.armor.toString() : '~', {
                    ...statProps,
                    left: 262,
                    top: card.armorTotal > 0 ? 231.25 : 241.25
                }),
                new FabricText(typeLabel, {
                    ...labelProps,
                    originY: 'center',
                    left: 150,
                    top: 242.5
                })
            );
            if (evilTwin) {
                canvas.add(new FabricText('EVIL TWIN', { ...labelProps, left: 150, top: 196 }));
            }
            break;
        }
        case 'artifact':
        case 'upgrade': {
            const untamed = card.house === 'untamed';
            const upgrade = card.type === 'upgrade';
            const bar = await loadAsset(`${card.house}_Upgrade.png`);
            bar.set({
                originX: 'center',
                originY: 'center',
                top: upgrade ? (untamed ? 39 : 41) : 40,
                left: 150
            });
            bar.scaleToWidth(untamed ? 270 : 280);
            canvas.add(
                bar,
                getCircularText(localizedName, topNameWidth).set({
                    originX: 'center',
                    left: 153,
                    top: upgrade && !untamed ? 15 : 13
                }),
                new FabricText(typeLabel, {
                    ...labelProps,
                    originY: 'center',
                    left: 153,
                    top: untamed ? (upgrade ? 54 : 55) : 56
                })
            );
            break;
        }
    }

    if (card.amber) {
        const amber = await loadAsset(`${card.house}_Aember_Bonus_${card.amber}.png`);
        amber.set({ top: 57.5, left: 17.5 });
        amber.scaleToHeight(172.5);
        canvas.add(amber);
    }

    canvas.renderAll();

    await fs.promises.mkdir(path.dirname(filename), { recursive: true });
    await pipeline(canvas.createJPEGStream(), fs.createWriteStream(filename));
    console.log(`Built Half Sized image for ${card.name || 'Unknown'}: ${localizedName}`);
    await Promise.all([artWindow.dispose(), canvas.dispose()]);
};

const nameSize = 20;
const measuringContext = util.createCanvasElement().getContext('2d');

// Shrinks a name until it fits the gap left for it on the banner
const fitNameSize = (text, maxWidth) => {
    measuringContext.font = `${nameSize}px TeutonFett`;
    const width = measuringContext.measureText(text).width;
    return width > maxWidth ? (nameSize * maxWidth) / width : nameSize;
};

const getCircularText = (text, maxWidth) => {
    const canvas = util.createCanvasElement();
    const ctx = canvas.getContext('2d');
    const radius = 600;
    const textHeight = 40;
    const arcRadius = radius - textHeight;
    // Drawn a grapheme at a time, so accents and Thai marks stay on their letters
    const graphemes = Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);

    canvas.width = 300;
    canvas.height = 262.5;
    ctx.fillStyle = '#fdfbfa';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 1;
    ctx.shadowOffsetX = -1.5;
    ctx.shadowOffsetY = 5;
    ctx.font = `${fitNameSize(text, maxWidth)}px TeutonFett`;
    ctx.translate(150, radius);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const widths = graphemes.map((grapheme) => ctx.measureText(grapheme).width);
    ctx.rotate(-widths.reduce((sum, width) => sum + width, 0) / arcRadius / 2);
    for (const [index, grapheme] of graphemes.entries()) {
        ctx.rotate(widths[index] / 2 / arcRadius);
        ctx.fillText(grapheme, 0, textHeight / 2 - radius);
        ctx.rotate(widths[index] / 2 / arcRadius);
    }

    return new FabricImage(canvas);
};

module.exports = buildHalfSize;
