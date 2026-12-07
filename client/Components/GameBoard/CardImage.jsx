import * as fabricModule from 'fabric';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { buildCard, cardImageFailed, houselessCards } from '../../archonMaker';
import { CardFallback, CardSkeleton } from './CardSkeleton';
import { useShownWidth } from './useShownWidth';

const fabric = fabricModule.fabric ?? fabricModule.default ?? fabricModule;
const canvasLinger = 3000;
const slowImageMs = 3000;

// Images already drawn on this page show at once, without the outline coming back while they are drawn again
const loadedImages = new Set();

/**
 * @typedef CardImageProps
 * @property {object} card // The card data to render an image for
 * @property {string} [cardBack] // The card back image to show if not showing the card image
 */

/**
 *
 * @param {CardImageProps} props
 */
const CardImage = ({ card, cardBack, size, halfSize, onMouseOver, onMouseOut }) => {
    const { i18n } = useTranslation();
    const user = useSelector((state) => state.account.user);
    const showAccolades =
        user?.settings?.optionSettings?.showAccolades !== undefined
            ? user.settings.optionSettings.showAccolades
            : true;
    const fabricRef = useRef(null);
    const [observeWidth, shownWidth] = useShownWidth();
    const renderIdRef = useRef(0);
    const enhancementSignature = Array.isArray(card?.enhancements)
        ? card.enhancements.join('|')
        : '';
    const [imageSrc, setImageSrc] = useState(null);
    const cardId = card?.id;
    const cardLocation = card?.location;
    const modifiedPower = card?.modifiedPower;
    const pseudoDamage = card?.pseudoDamage;
    const wardBroken = card?.wardBroken;
    const facedown = card?.facedown;
    const tokens = card?.tokens || {};
    const amberTokens = tokens.amber;
    const armorTokens = tokens.armor;
    const awakeningTokens = tokens.awakening;
    const corrosionTokens = tokens.corrosion;
    const damageTokens = tokens.damage;
    const depthTokens = tokens.depth;
    const disruptionTokens = tokens.disruption;
    const doomTokens = tokens.doom;
    const enrageTokens = tokens.enrage;
    const fuseTokens = tokens.fuse;
    const gloryTokens = tokens.glory;
    const growthTokens = tokens.growth;
    const ignoranceTokens = tokens.ignorance;
    const knowledgeTokens = tokens.knowledge;
    const mutationTokens = tokens.mutation;
    const powerTokens = tokens.power;
    const schemeTokens = tokens.scheme;
    const timeTokens = tokens.time;
    const wardTokens = tokens.ward;
    const warrantTokens = tokens.warrant;
    const yeaTokens = tokens.yea;
    const nayTokens = tokens.nay;
    const wisdomTokens = tokens.wisdom;
    const hatchTokens = tokens.hatch;
    const paintTokens = tokens.paint;
    const tradeTokens = tokens.trade;
    const stunTokens = tokens.stun;
    const imageExtension = halfSize ? 'jpg' : 'png';
    const languageSegment = i18n.language === 'en' ? '' : `${i18n.language}/`;
    const imageName = card?.image ? card.image.replace(/\*/g, '_') : '';
    const localizedImageUrl = `/img/cards/${
        halfSize ? 'halfSize/' : ''
    }${languageSegment}${imageName}.${imageExtension}`;
    const englishImageUrl = `/img/cards/${
        halfSize ? 'halfSize/' : ''
    }${imageName}.${imageExtension}`;
    const isHouselessByNumber = /^[ARS]/.test(String(card?.number ?? ''));
    const shouldRenderCanvas =
        Boolean(card?.maverick) ||
        Boolean(card?.anomaly) ||
        (card?.id && houselessCards.includes(card.id)) ||
        isHouselessByNumber ||
        (Array.isArray(card?.enhancements) && card.enhancements.length > 0) ||
        card?.location === 'play area' ||
        card?.location === 'zoom';

    const [status, setStatus] = useState(() => ({ src: localizedImageUrl, value: 'loading' }));
    const loaded = (src) => {
        loadedImages.add(src);
        setStatus({ src, value: 'loaded' });
    };
    const current = loadedImages.has(localizedImageUrl)
        ? 'loaded'
        : status.src === localizedImageUrl
        ? status.value
        : 'loading';

    useEffect(() => {
        setImageSrc(localizedImageUrl);
    }, [localizedImageUrl]);

    useEffect(() => {
        if (current !== 'loading' || card?.facedown) {
            return;
        }
        const timer = setTimeout(
            () => setStatus({ src: localizedImageUrl, value: 'slow' }),
            slowImageMs
        );
        return () => clearTimeout(timer);
    }, [current, localizedImageUrl, card?.facedown]);
    const setCanvasRef = useCallback(
        (node) => {
            observeWidth(node);
            if (!node) {
                const canvas = fabricRef.current;
                fabricRef.current = null;
                // Disposing clears the canvas, and a card leaving the board flies off with it
                if (canvas) {
                    setTimeout(() => canvas.dispose(), canvasLinger);
                }
                return;
            }

            if (!fabricRef.current) {
                try {
                    fabricRef.current = new fabric.StaticCanvas(node, {
                        enableRetinaScaling: false
                    });
                    fabricRef.current.renderOnAddRemove = false;
                } catch {
                    fabricRef.current = null;
                }
            }
        },
        [observeWidth]
    );

    useEffect(() => {
        const canvas = fabricRef.current;
        if (!canvas || !card || card.facedown || shownWidth === null) {
            return;
        }

        const renderId = ++renderIdRef.current;
        canvas.clear();

        (async () => {
            try {
                await buildCard(canvas, {
                    ...card,
                    size,
                    halfSize,
                    showAccolades,
                    shownWidth,
                    url: localizedImageUrl
                });
            } catch {
                // ignore
            }

            if (renderId !== renderIdRef.current) {
                return;
            }
            if (cardImageFailed(localizedImageUrl, halfSize)) {
                setStatus({ src: localizedImageUrl, value: 'failed' });
            } else {
                loaded(localizedImageUrl);
            }
        })();
    }, [
        card,
        cardId,
        enhancementSignature,
        cardLocation,
        modifiedPower,
        amberTokens,
        armorTokens,
        awakeningTokens,
        corrosionTokens,
        damageTokens,
        depthTokens,
        disruptionTokens,
        doomTokens,
        enrageTokens,
        fuseTokens,
        gloryTokens,
        growthTokens,
        ignoranceTokens,
        knowledgeTokens,
        mutationTokens,
        powerTokens,
        schemeTokens,
        timeTokens,
        wardTokens,
        warrantTokens,
        yeaTokens,
        nayTokens,
        wisdomTokens,
        hatchTokens,
        paintTokens,
        tradeTokens,
        stunTokens,
        pseudoDamage,
        wardBroken,
        facedown,
        size,
        halfSize,
        showAccolades,
        localizedImageUrl,
        shownWidth,
        i18n.language
    ]);

    if (card?.facedown) {
        if (halfSize) {
            // The .card-image.halfSize container clips overflow. The inner
            // div maintains the cardback's natural 5:7 aspect ratio so the
            // bottom is cropped rather than squished.
            return <div className='half-size-cardback'>{cardBack || <div />}</div>;
        }
        return cardBack || <div />;
    }

    const cardName = card?.locale?.[i18n.language]?.name || card?.name || card?.id;
    const placeholder =
        current === 'loaded' || !card ? null : current === 'loading' ? (
            <CardSkeleton type={card.type} />
        ) : (
            <CardFallback name={cardName} slow={current === 'slow'} />
        );

    if (!shouldRenderCanvas) {
        if (!imageSrc) {
            return <div className='block h-full w-full' />;
        }
        return (
            <>
                {placeholder}
                <img
                    src={imageSrc}
                    onLoad={() => loaded(localizedImageUrl)}
                    onError={() => {
                        if (imageSrc !== englishImageUrl) {
                            setImageSrc(englishImageUrl);
                        } else {
                            setStatus({ src: localizedImageUrl, value: 'failed' });
                        }
                    }}
                    onMouseOver={
                        onMouseOver
                            ? () =>
                                  onMouseOver({
                                      image: (
                                          <CardImage
                                              card={{ ...card, location: 'zoom' }}
                                              cardBack={cardBack}
                                          />
                                      ),
                                      size: 'normal'
                                  })
                            : undefined
                    }
                    onMouseOut={onMouseOut}
                    className='block h-full w-full'
                />
            </>
        );
    }

    return (
        <>
            {placeholder}
            <canvas
                onMouseOver={
                    onMouseOver
                        ? () =>
                              onMouseOver({
                                  image: (
                                      <CardImage
                                          card={{ ...card, location: 'zoom' }}
                                          cardBack={cardBack}
                                      />
                                  ),
                                  size: 'normal'
                              })
                        : null
                }
                onMouseOut={onMouseOut}
                className='relative block h-full w-full'
                ref={setCanvasRef}
            />
        </>
    );
};

export default CardImage;
