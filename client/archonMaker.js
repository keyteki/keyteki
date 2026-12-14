import { FabricImage, FabricObject, FabricText, Line, Shadow, StaticCanvas, util } from 'fabric';
import QRCode from 'qrcode';

import { Constants } from './constants';

// Fabric 7 places objects by their centre by default; every layout here is measured from the top left
FabricObject.ownDefaults.originX = 'left';
FabricObject.ownDefaults.originY = 'top';

const imageAssets = import.meta.glob('./assets/img/**/*.{png,jpg,jpeg,svg}', {
    eager: true,
    import: 'default'
});
const imageUrl = (path) => imageAssets[`./assets/img/${path}`];

const EnhancementBaseImages = {};
const HouseIcons = {};
const IdBackHouseIcons = {};
const CardTypesIcons = {};
const IdBackDecals = {};
const IdBackBlanksIcons = {};
const SetIcons = {};
const DeckCards = { halfSize: {}, cards: {} };
const EnhancementPipImages = {};
let AnomalyIcon;
let DeckListIcon;
let MaverickIcon;
let TCOIcon;
let DefaultCard;
const Tokens = {};
let cacheLoaded = false;
let cachePromise;
const Rarities = {};

const fontProps = {
    fontWeight: 600,
    fontFamily: 'PoppinsMedium',
    fontSize: 10
};
const shadow = new Shadow({ color: 'Black', offsetX: 3, offsetY: 3, blur: 4 });
const smallShadow = new Shadow({ color: 'Black', offsetX: 1, offsetY: 1, blur: 1 });
const tokenShadow = new Shadow({ color: 'rgba(0, 0, 0, 0.55)', offsetX: 0, offsetY: 2, blur: 7 });
const deckNameShadow = new Shadow({ color: 'rgba(0,0,0,0.3)', offsetX: 5, offsetY: 5, blur: 5 });
const cardBackDecal = undefined;

const gigantic2s = [
    'deusillus2',
    'ultra-gravitron2',
    'niffle-kong2',
    'tormax2',
    'wretched-anathema2',
    'sirs-colossus2',
    'bawretchadontius2',
    'boosted-b4-rry2',
    'dodger-s-102',
    'cadet-allison2',
    'j43g3r-v2',
    'titanic-bumblebird2',
    'ascendant-hester2',
    'horizon-saber2',
    'the-golden-queen2',
    'gigantor2',
    'monster-zero2',
    'kulsha2',
    'zomok2',
    'hydrogan2'
];

const skybeasts = [
    'akugyo',
    'alien-puffer',
    'anvil-crawler',
    'beehemoth',
    'blue-æmberdrake',
    'colossipede',
    'falcron',
    'grinder-swarm',
    'grizzled-wyvern',
    'hungry-hippogriff',
    'icarus-20',
    'impzilla',
    'lancet',
    'malifi-dragon',
    'naja',
    'red-æmberdrake',
    'rorqual',
    'screeyan',
    'sentient-cloud',
    'titanarpon',
    'tyrannus-aquilae',
    'volax',
    'yellow-æmberdrake'
];

// The MV API doesn't provide proper per-house images for these cards.
export const houselessCards = [
    'build-your-champion',
    'digging-up-the-monster',
    'tomes-gigantica',
    ...skybeasts
];

export const cardImageFailed = (url, halfSize) => !DeckCards[halfSize ? 'halfSize' : 'cards'][url];

const fetchImage = (url) => util.loadImage(url).catch(() => null);

const loadImage = async (url) => {
    if (!url) {
        return null;
    }
    const image = await fetchImage(url);
    if (image) {
        return image;
    }
    const locale = Constants.Locales.find((x) => url.includes(`/${x}/`));
    return locale ? fetchImage(url.replace(`/${locale}/`, '/')) : null;
};

// Holds the promise, so cards drawn at the same time share one request
const lazyImages = new Map();
const loadLazyImage = (url) => {
    if (!lazyImages.has(url)) {
        lazyImages.set(url, loadImage(url));
    }
    return lazyImages.get(url);
};

let blank;
const picture = (element, { width, height, ...props } = {}) => {
    if (!element && !blank) {
        blank = document.createElement('canvas');
        blank.width = blank.height = 1;
    }
    const image = new FabricImage(element || blank, props);
    if (width) {
        image.scaleToWidth(width);
    }
    if (height) {
        image.scaleToHeight(height);
    }
    return image;
};

// The browser shrinks a large canvas badly, so draw at the size it is shown
const drawingScale = (width, shownWidth) =>
    shownWidth > 0 ? (shownWidth * (window.devicePixelRatio || 1)) / width : 1;

// One off-screen canvas draws every image and copies it out, so the page's canvases are plain elements
// that keep their picture after the card leaves the board
let painter;
const paint = (target, width, height, scale, objects) => {
    if (!painter) {
        painter = new StaticCanvas(undefined, {
            enableRetinaScaling: false,
            renderOnAddRemove: false
        });
    }
    const backWidth = Math.round(width * scale);
    const backHeight = Math.round(height * scale);
    painter.setDimensions({ width: backWidth, height: backHeight });
    painter.setViewportTransform([scale, 0, 0, scale, 0, 0]);
    // Resizing resets the smoothing
    painter.getContext().imageSmoothingQuality = 'high';
    painter.add(...objects);
    painter.renderAll();

    target.width = backWidth;
    target.height = backHeight;
    target.getContext('2d').drawImage(painter.getElement(), 0, 0);
    painter.clear();
};

// Firefox shrinks an image in one bilinear pass, which shreds card art drawn at a few times smaller than it
// was made, so halve it until one more halving would undershoot
const shrunkImages = new Map();
const shrinkTo = (source, key, targetWidth) => {
    let width = source?.naturalWidth || source?.width || 0;
    let halvings = 0;
    while (targetWidth > 0 && width / 2 >= targetWidth) {
        width /= 2;
        halvings++;
    }
    if (halvings === 0) {
        return source;
    }
    const cacheKey = `${key}|${halvings}`;
    if (!shrunkImages.has(cacheKey)) {
        let current = source;
        for (let step = 0; step < halvings; step++) {
            const next = document.createElement('canvas');
            next.width = Math.max(1, Math.round((current.naturalWidth || current.width) / 2));
            next.height = Math.max(1, Math.round((current.naturalHeight || current.height) / 2));
            const context = next.getContext('2d');
            context.imageSmoothingQuality = 'high';
            context.drawImage(current, 0, 0, next.width, next.height);
            current = next;
        }
        if (shrunkImages.size > 400) {
            shrunkImages.delete(shrunkImages.keys().next().value);
        }
        shrunkImages.set(cacheKey, current);
    }
    return shrunkImages.get(cacheKey);
};

async function cacheImages() {
    if (cacheLoaded) {
        return;
    }

    if (cachePromise) {
        return cachePromise;
    }

    const loadEntries = async (entries, target) =>
        Promise.all(
            entries.map(async ([key, path]) => {
                target[key] = await loadImage(path);
            })
        );

    cachePromise = (async () => {
        await Promise.all([
            // Fabric caches the width of each character, so measuring before a font arrives fixes the wrong widths
            ...['PoppinsMedium', 'Bombardier'].map((font) =>
                document.fonts?.load(`20px ${font}`).catch(() => undefined)
            ),
            loadEntries(Object.entries(Constants.HouseIconPaths), HouseIcons),
            loadEntries(Object.entries(Constants.CardTypesPaths), CardTypesIcons),
            loadEntries(Object.entries(Constants.IdBackHousePaths), IdBackHouseIcons),
            loadEntries(Object.entries(Constants.IdBackBlanksPaths), IdBackBlanksIcons),
            loadEntries(Object.entries(Constants.SetIconPaths), SetIcons),
            loadEntries(Object.entries(Constants.EnhancementBaseImages), EnhancementBaseImages),
            loadEntries(Object.entries(Constants.EnhancementPips), EnhancementPipImages)
        ]);

        const [
            tcoIcon,
            deckListIcon,
            rarityCommon,
            rarityRare,
            raritySpecial,
            rarityUncommon,
            rarityEvilTwin,
            rarityTide,
            maverickIcon,
            anomalyIcon,
            defaultCard,
            modifiedPowerToken,
            armorToken,
            cardBackDecalImage
        ] = await Promise.all([
            loadImage(imageUrl('idbacks/tco.png')),
            loadImage(imageUrl('idbacks/decklist-h.png')),
            loadImage(imageUrl('idbacks/Common.png')),
            loadImage(imageUrl('idbacks/Rare.png')),
            loadImage(imageUrl('idbacks/Special.png')),
            loadImage(imageUrl('idbacks/Uncommon.png')),
            loadImage(imageUrl('idbacks/evil-twin.png')),
            loadImage(imageUrl('idbacks/tide.png')),
            loadImage(Constants.MaverickIcon),
            loadImage(Constants.AnomalyIcon),
            loadImage(Constants.DefaultCard),
            loadImage(Constants.Tokens.ModifiedPower),
            loadImage(Constants.Tokens.Armor),
            cardBackDecal ? loadImage(Constants.IdBackDecals[cardBackDecal]) : undefined
        ]);

        if (cardBackDecal && cardBackDecalImage) {
            IdBackDecals[cardBackDecal] = cardBackDecalImage;
        }

        TCOIcon = tcoIcon;
        DeckListIcon = deckListIcon;
        Rarities.Common = rarityCommon;
        Rarities.Token = Rarities.Rare = rarityRare;
        Rarities.Special = raritySpecial;
        Rarities.Uncommon = rarityUncommon;
        Rarities['Evil Twin'] = rarityEvilTwin;
        Rarities['The Tide'] = rarityTide;
        MaverickIcon = maverickIcon;
        AnomalyIcon = anomalyIcon;
        DefaultCard = defaultCard;
        Tokens.ModifiedPower = modifiedPowerToken;
        Tokens.armor = armorToken;
        cacheLoaded = true;
    })().catch((error) => {
        cachePromise = undefined;
        throw error;
    });

    return cachePromise;
}

const cardData = {
    size: 20,
    start: { x: 56, y: 148 }
};
const columnStarts = [cardData.start.x, 312, 568];
const deckListRight = 800;

// Cuts a name short, by what it measures, so it ends before the next column
const truncatedText = (text, props, maxWidth) => {
    const object = new FabricText(text, props);
    const graphemes = Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);
    while (object.width > maxWidth && graphemes.length > 1) {
        graphemes.pop();
        object.set('text', `${graphemes.join('').trimEnd()}…`);
    }
    return object;
};

// Shrinks a name, by what it measures, so it fits the space left for it
const fittedText = (text, props, maxWidth) => {
    const object = new FabricText(text, props);
    if (object.width > maxWidth) {
        object.set('fontSize', (object.fontSize * maxWidth) / object.width);
    }
    return object;
};

const placeCard = (card, language, x, y, right) => {
    const name = card.locale && card.locale[language] ? card.locale[language].name : card.name;
    const icons = [card.is_maverick, card.is_anomaly, card.rarity === 'Token'].filter(
        Boolean
    ).length;

    const rarity = picture(Rarities[card.rarity], {
        left: x,
        top: y,
        shadow: smallShadow,
        width: cardData.size
    });
    const number = new FabricText(card.number.toString(), {
        ...fontProps,
        fontSize: 14,
        left: x + rarity.getScaledWidth() + 2,
        top: y + 2
    });
    const typeIcon = picture(CardTypesIcons[card.type], {
        left: x + rarity.getScaledWidth() + number.getScaledWidth() + 2,
        top: y,
        shadow: smallShadow,
        width: cardData.size
    });
    const titleLeft = x + rarity.getScaledWidth() + 28 + typeIcon.getScaledWidth();
    const title = truncatedText(
        name,
        {
            ...fontProps,
            fontWeight: 300,
            fontSize: 14,
            fill: card.enhancements ? '#0081ad' : 'black',
            left: titleLeft,
            top: y + 2
        },
        right - titleLeft - icons * 20 - (icons ? 6 : 0)
    );
    const objects = [number, title, rarity, typeIcon];

    let iconX =
        x + rarity.getScaledWidth() + 32 + typeIcon.getScaledWidth() + title.getScaledWidth() + 2;
    if (card.is_maverick) {
        objects.push(picture(MaverickIcon, { left: iconX, top: y, shadow, height: cardData.size }));
        iconX += 20;
    }
    if (card.is_anomaly) {
        objects.push(picture(AnomalyIcon, { left: iconX, top: y, shadow, height: cardData.size }));
    }
    if (card.rarity === 'Token') {
        objects.push(picture(HouseIcons[card.house], { left: iconX, top: y, shadow, height: 20 }));
    }

    return objects;
};

const deckListWidth = 840;
const deckListHeight = 600;

export const buildDeckList = async (
    target,
    deck,
    language,
    translate,
    showAccolades = true,
    shownWidth = 0,
    isCurrent = () => true
) => {
    await cacheImages();
    const width = deckListWidth;
    const height = deckListHeight;
    const scale = drawingScale(width, shownWidth);

    if (!deck.houses) {
        if (isCurrent()) {
            paint(target, width, height, scale, [picture(DefaultCard, { width })]);
        }
        return;
    }

    const accolades =
        showAccolades && deck.accolades ? deck.accolades.filter((a) => a.shown).slice(0, 4) : [];
    const [qrCode, accoladeImages] = await Promise.all([
        QRCode.toCanvas(
            document.createElement('canvas'),
            `https://www.keyforgegame.com/deck-details/${deck.uuid}`,
            { margin: 3 }
        ),
        Promise.all(accolades.map(({ image }) => loadLazyImage(image)))
    ]);
    if (!isCurrent()) {
        return;
    }

    const order = ['action', 'artifact', 'creature', 'upgrade'];
    const houses = [...deck.houses].sort();
    const headingProps = { fontWeight: 800, fontFamily: 'PoppinsMedium', fontSize: 20 };
    const lineStyle = { fill: 'black', stroke: 'black', strokeWidth: 2 };
    const houseData = {
        0: { x: 50, y: 101 },
        1: { x: 306, y: 101 },
        2: { x: 562, y: 101 }
    };

    const cardList = [];
    const nonDeckCards = [];
    const prophecyCards = [];

    for (const { count, card } of deck.cards) {
        if (!card || card.isNonDeck) {
            if (card && card.type === 'archon power') {
                continue;
            }
            if (card && card.type === 'prophecy') {
                prophecyCards.push(card);
            } else {
                nonDeckCards.push(card);
            }
            continue;
        }

        for (let i = 0; i < count; i++) {
            cardList.push({
                ...card,
                is_maverick: !!card.maverick,
                is_anomaly: !!card.anomaly,
                type: card.type.replace(/\d/g, ''),
                rarity:
                    card.rarity === 'FIXED' || card.rarity === 'Variant' ? 'Special' : card.rarity
            });
        }
    }

    const objects = [
        picture(DeckListIcon),
        new Line([80, 136, 288, 136], lineStyle),
        new Line([336, 136, 544, 136], lineStyle),
        new Line([592, 136, 800, 136], lineStyle),
        picture(qrCode, { left: 737, top: 13, width: 90 }),
        picture(SetIcons[deck.expansion], { left: 185, top: 72, width: 20 }),
        new FabricText('DECK LIST', { ...headingProps, fontWeight: 200, left: 210, top: 72 }),
        picture(TCOIcon, { left: 757, top: 567, width: 40 }),
        fittedText(
            deck.name,
            {
                originX: 'center',
                originY: 'center',
                left: 250,
                top: 41,
                fontFamily: 'PoppinsMedium',
                fontSize: 20,
                fontWeight: 300,
                fill: '#fff',
                shadow: deckNameShadow
            },
            370
        )
    ];

    for (const [index, house] of houses.entries()) {
        const { x, y } = houseData[index];
        objects.push(
            new FabricText(
                translate(house).replace(/^\w/, (c) => c.toUpperCase()),
                { ...headingProps, fontSize: 25, left: x + 35, top: y + 5 }
            ),
            picture(HouseIcons[house], { left: x, top: y, shadow, height: 30 })
        );
    }

    // Prophecies sit in one evenly spaced row along the bottom
    for (const [index, card] of prophecyCards.entries()) {
        const x = 60 + index * 190;
        objects.push(...placeCard(card, language, x, 538, Math.min(x + 182, deckListRight)));
    }

    for (const [index, card] of nonDeckCards.entries()) {
        const y = (prophecyCards.length > 0 ? 566 : 538) + index * 28;
        objects.push(...placeCard(card, language, cardData.start.x, y, columnStarts[1] - 8));
    }

    cardList.sort(
        (a, b) =>
            houses.indexOf(a.house) - houses.indexOf(b.house) ||
            order.indexOf(a.type) - order.indexOf(b.type) ||
            +a.number - +b.number
    );
    for (const [index, card] of cardList.entries()) {
        const column = Math.min(Math.floor(index / 12), 2);
        const x = columnStarts[column];
        const y = cardData.start.y + (index - column * 12) * 28;
        const right = column < 2 ? columnStarts[column + 1] - 8 : deckListRight;
        objects.push(...placeCard(card, language, x, y, right));
    }

    for (const [index, image] of accoladeImages.entries()) {
        objects.push(
            picture(image, {
                left: 450 + index * 58,
                top: 35,
                shadow,
                height: 50
            })
        );
    }

    paint(target, width, height, scale, objects);
};

/**
 * @param {HTMLCanvasElement} target
 * @param {import('./Components/Decks/DeckList').Deck} deck
 * @param {boolean} showDeckName
 */
export const buildCardBack = async (
    target,
    deck,
    showDeckName,
    shownWidth = 0,
    isCurrent = () => true
) => {
    await cacheImages();
    if (!isCurrent()) {
        return;
    }
    const width = 300;
    const height = 420;
    const scale = drawingScale(width, shownWidth);

    if (!deck.houses) {
        paint(target, width, height, scale, [picture(DefaultCard, { width })]);
        return;
    }

    const evil = deck.cards.some((card) => card.card && card.card.rarity === 'Evil Twin');

    const hash = deck.name.split('').reduce(function (a, b) {
        a = (a << 5) - a + b.charCodeAt(0);
        return a & a;
    }, 0);
    let number = ((hash < 0 ? -hash : hash) % 7) + 1;

    if (!IdBackBlanksIcons[number]) {
        number = 1;
    }

    const objects = [
        picture(IdBackBlanksIcons[`${number}${evil ? '_evil' : ''}`], { width }),
        picture(IdBackHouseIcons[deck.houses[0]], { left: 22.5, top: 35, width: 75 }),
        picture(IdBackHouseIcons[deck.houses[1]], { left: 112.5, top: 10, width: 75 }),
        picture(IdBackHouseIcons[deck.houses[2]], { left: 202.5, top: 35, width: 75 })
    ];

    if (cardBackDecal) {
        objects.push(picture(IdBackDecals[cardBackDecal], { width }));
    }

    if (showDeckName) {
        objects.push(picture(getCircularText(deck.name, width, scale), { top: 345, width }));
    }

    paint(target, width, height, scale, objects);
};

export const buildCard = async (
    target,
    {
        maverick,
        anomaly,
        number,
        enhancements,
        image,
        url,
        halfSize,
        modifiedPower,
        tokens = {},
        showAccolades = true,
        shownWidth = 0,
        ...card
    },
    isCurrent = () => true
) => {
    await cacheImages();
    const tokenFontProps = {
        ...fontProps,
        fill: '#fdfbfa',
        fontSize: 35,
        fontFamily: 'Bombardier',
        fontWeight: 500,
        originX: 'center',
        originY: 'center',
        textAlign: 'center',
        stroke: 'black',
        strokeWidth: 4,
        paintFirst: 'stroke',
        shadow
    };

    const cards = DeckCards[halfSize ? 'halfSize' : 'cards'];
    const cacheKey = url || image;
    cards[cacheKey] = await loadLazyImage(url);

    const width = 300;
    const height = halfSize ? 262.5 : 420;
    const scale = drawingScale(width, shownWidth);
    const gigantic2 = gigantic2s.includes(card.id) && !image.includes('complete');

    const objects = [
        picture(
            shrinkTo(cards[cacheKey], `${halfSize ? 'half' : 'full'}|${cacheKey}`, width * scale),
            { width }
        )
    ];

    const amber = card.cardPrintedAmber ? card.cardPrintedAmber : card.amber;
    const bonusIcons = amber > 0 || (enhancements && enhancements.length > 0);

    if (
        maverick ||
        anomaly ||
        houselessCards.includes(card.id) ||
        /^[ARS]/.test(String(number ?? ''))
    ) {
        let house;
        if (maverick) {
            objects.push(
                picture(await loadLazyImage(Constants.MaverickCornerImage), { left: 210 })
            );
            house = maverick;
        } else if (anomaly) {
            house = anomaly;
        } else {
            house = card.house || card.printedHouse;
        }

        const overlays = bonusIcons
            ? Constants.MaverickHouseAmberImages
            : Constants.MaverickHouseImages;
        objects.push(picture(await loadLazyImage(overlays[house])));
    }

    if (enhancements && enhancements.length > 0 && enhancements[0] !== '') {
        const top = 59 + (amber ? amber * 30 : 0);
        objects.push(
            picture(
                EnhancementBaseImages[enhancements.length],
                gigantic2 ? { left: width - top, top: 14, angle: 90 } : { left: 14, top }
            )
        );

        for (const [index, pip] of enhancements.entries()) {
            objects.push(
                picture(
                    EnhancementPipImages[pip.replace(/[ ]/gi, '')],
                    gigantic2
                        ? { left: width - top - 8 - index * 31, top: 21, angle: 90 }
                        : { left: 21, top: top + 10 + index * 31 }
                )
            );
        }
    }

    const accolades =
        showAccolades && !halfSize && card.location === 'zoom' && card.accolades
            ? card.accolades.filter((a) => a.shown).slice(0, 3)
            : [];
    if (accolades.length > 0) {
        let accoladeX = 235;
        let startY = 65;
        if (card.type === 'prophecy') {
            accoladeX = 255;
            startY = 10;
        } else if (card.type === 'creature' || card.type === 'action') {
            startY = 25;
        } else if (card.type === 'upgrade') {
            startY = 200;
        }

        for (const [index, { image }] of accolades.entries()) {
            objects.push(
                picture(await loadLazyImage(image), {
                    left: accoladeX,
                    top: startY + index * 55,
                    shadow,
                    width: 40
                })
            );
        }
    }

    if (card.location === 'play area' || card.inPlay) {
        if (card.type === 'creature') {
            const statTop = halfSize
                ? 195
                : image.includes('-complete')
                  ? 250
                  : card.isToken
                    ? 247
                    : 220;
            const completeShift = !halfSize && image.includes('-complete') ? 5 : 0;

            const totalPower = modifiedPower - (tokens.power ? tokens.power : 0);
            if (modifiedPower && totalPower !== card.powerPrinted) {
                const left = 10 - completeShift;
                objects.push(
                    picture(Tokens.ModifiedPower, { left, top: statTop, width: 60 }),
                    new FabricText(totalPower.toString(), {
                        ...tokenFontProps,
                        left: left + 30,
                        top: statTop + 30
                    })
                );
            }

            if (tokens.armor || card.armorPrinted) {
                const left = 230 + completeShift;
                objects.push(
                    picture(Tokens.armor, { left, top: statTop, width: 60 }),
                    new FabricText(tokens.armor ? tokens.armor.toString() : '0', {
                        ...tokenFontProps,
                        left: left + 30,
                        top: statTop + 30
                    })
                );
            }
        }

        const printTokens = getCountersForCard({ ...card, tokens });
        if (printTokens.length > 0) {
            // Tokens stay inside the card art: above the name banner on a full card, and the whole of a half-size one
            const artTop = 30;
            const artBottom = 200;
            const artLeft = 30;
            // Accolades run down the right of the art, except on an upgrade, where they are below it
            const artRight = accolades.length > 0 && card.type !== 'upgrade' ? 230 : 270;
            const artWidth = artRight - artLeft;
            const artHeight = artBottom - artTop;
            const centerX = (artLeft + artRight) / 2;
            const centerY = (artTop + artBottom) / 2;

            const total = printTokens.length;
            const preferredTokenWidth = 90;

            // Take the grid that fits the largest tokens, preferring fewer rows and then fewer columns
            let cols = 1;
            let rows = total;
            let tokenWidth = -Infinity;
            for (let c = 1; c <= total; c++) {
                const r = Math.ceil(total / c);
                const tw = Math.min(preferredTokenWidth, artWidth / c, artHeight / r);
                if (
                    tw > tokenWidth ||
                    (tw === tokenWidth && (r < rows || (r === rows && c < cols)))
                ) {
                    cols = c;
                    rows = r;
                    tokenWidth = tw;
                }
            }

            const startY = centerY - ((rows - 1) * tokenWidth) / 2;

            for (const [index, { name, count, fade, showValue }] of printTokens.entries()) {
                const row = Math.floor(index / cols);
                const colIndex = index % cols;
                const tokensInRow = Math.min(cols, total - row * cols);
                const rowStartX = centerX - ((tokensInRow - 1) * tokenWidth) / 2;
                const left = rowStartX + colIndex * tokenWidth;
                const top = startY + row * tokenWidth;

                objects.push(
                    picture(await loadLazyImage(imageUrl(`${name}.png`)), {
                        originX: 'center',
                        originY: 'center',
                        opacity: fade ? 0.6 : 1,
                        left,
                        top,
                        shadow: tokenShadow,
                        width: tokenWidth
                    })
                );
                if (showValue) {
                    const tokenScale = tokenWidth / 106;
                    objects.push(
                        new FabricText(count.toString(), {
                            ...tokenFontProps,
                            fontSize: 50 * tokenScale,
                            top,
                            left: left + (name === 'power' ? 4 : -1) * tokenScale
                        })
                    );
                }
            }
        }
    }

    if (isCurrent()) {
        paint(target, width, height, scale, objects);
    }
};

// Draws the deck name along the arc of the card back's name plate, shrunk to fit it
const getCircularText = (text, width, scale) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const radius = 700;
    const textHeight = 40;
    const arcRadius = radius - textHeight;
    const maxWidth = 200;
    const graphemes = Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);

    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(75 * scale);
    ctx.scale(scale, scale);
    ctx.font = '18.9px PoppinsMedium';
    const measured = ctx.measureText(text).width;
    if (measured > maxWidth) {
        ctx.font = `${(18.9 * maxWidth) / measured}px PoppinsMedium`;
    }
    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'rgb(32,32,32)';
    ctx.lineWidth = 1;
    ctx.translate(width / 2, radius);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const widths = graphemes.map((grapheme) => ctx.measureText(grapheme).width);
    ctx.rotate(-widths.reduce((sum, w) => sum + w, 0) / arcRadius / 2);
    for (const [index, grapheme] of graphemes.entries()) {
        ctx.rotate(widths[index] / 2 / arcRadius);
        ctx.strokeText(grapheme, 0, textHeight / 2 - radius);
        ctx.fillText(grapheme, 0, textHeight / 2 - radius);
        ctx.rotate(widths[index] / 2 / arcRadius);
    }
    return canvas;
};

const getCountersForCard = (card) => {
    const singleValueCounters = ['ward', 'enrage', 'doom', 'stun'];
    const order = [
        'amber',
        'damage',
        'power',
        'ward',
        'enrage',
        'stun',
        'awakening',
        'corrosion',
        'depth',
        'disruption',
        'doom',
        'fuse',
        'glory',
        'growth',
        'ignorance',
        'knowledge',
        'scheme',
        'time',
        'warrant',
        'yea',
        'nay',
        'wisdom',
        'hatch',
        'paint',
        'trade',
        'mineralize',
        'mutation'
    ];
    let counters = [];

    for (const [key, token] of Object.entries(card.tokens || {})) {
        if (key === 'armor') {
            continue;
        }
        counters.push({
            name: key,
            count: token,
            fade: key === 'ward' && card.wardBroken,
            showValue: token > 1 || !singleValueCounters.includes(key)
        });
    }

    for (const upgrade of card.upgrades || []) {
        counters = counters.concat(getCountersForCard(upgrade));
    }

    counters = counters.filter((counter) => counter.count >= 0);
    counters = counters.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));

    if (card.pseudoDamage) {
        counters.unshift({
            name: 'damage',
            count: card.pseudoDamage,
            fade: true,
            showValue: true
        });
    }

    return counters;
};
