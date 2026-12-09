import { cardHoverStore } from './cardHoverStore';
import { dragStore } from './dragStore';
import { holdToDrag } from './HoldTouchSensor';

const clickSwallowTime = 600;

// A card held on a touch screen shows its zoom, and sliding the finger moves it on to the cards it passes. A tap
// still clicks the card, and a held card is not clicked when let go.
const onBoard = (element) => !!element?.closest?.('.board-root, [data-popup], [data-sheet]');

export const installHoldPreview = () => {
    let timer = null;
    let start = null;
    let under = null;
    let shown = false;

    const swallowClick = () => {
        const until = performance.now() + clickSwallowTime;
        const swallow = (event) => {
            if (performance.now() < until) {
                event.preventDefault();
                event.stopPropagation();
            }
            document.removeEventListener('click', swallow, true);
        };
        document.addEventListener('click', swallow, true);
        setTimeout(() => document.removeEventListener('click', swallow, true), clickSwallowTime);
    };

    const stop = () => {
        clearTimeout(timer);
        timer = null;
        start = null;
        document.removeEventListener('touchmove', onTouchMove, true);
        if (shown) {
            shown = false;
            cardHoverStore.setHolding(false);
            cardHoverStore.hideFrom(under);
            cardHoverStore.clear();
            swallowClick();
        }
        under = null;
    };

    const onTouchMove = (event) => {
        const touch = event.touches[0];
        if (!touch) {
            return;
        }
        if (!shown) {
            if (
                Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > holdToDrag.tolerance
            ) {
                stop();
            }
            return;
        }
        if (dragStore.getState().uuid) {
            shown = false;
            cardHoverStore.setHolding(false);
            stop();
            return;
        }
        if (event.cancelable) {
            event.preventDefault();
        }
        const next = document.elementFromPoint(touch.clientX, touch.clientY);
        // Over a gap between cards the last card stays shown
        if (next && next !== under) {
            under = next;
            cardHoverStore.showFrom(next);
        }
    };

    const onPointerDown = (event) => {
        cardHoverStore.setTouching(event.pointerType === 'touch');
        if (event.pointerType !== 'touch' || !onBoard(event.target)) {
            return;
        }
        stop();
        start = { x: event.clientX, y: event.clientY };
        under = event.target;
        document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
        timer = setTimeout(() => {
            timer = null;
            cardHoverStore.setHolding(true);
            cardHoverStore.showFrom(under, true);
            shown = cardHoverStore.isShowing();
            if (!shown) {
                cardHoverStore.setHolding(false);
            }
        }, holdToDrag.hold);
    };
    const onPointerMove = (event) => {
        if (event.pointerType === 'mouse') {
            cardHoverStore.setTouching(false);
        }
    };
    const onMouseOver = (event) => {
        if (!shown) {
            cardHoverStore.noteHovered(event.target);
        }
    };
    const onContextMenu = (event) => {
        if (shown || timer) {
            event.preventDefault();
        }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', stop, true);
    document.addEventListener('pointercancel', stop, true);
    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    return () => {
        stop();
        cardHoverStore.setTouching(false);
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('pointermove', onPointerMove, true);
        document.removeEventListener('pointerup', stop, true);
        document.removeEventListener('pointercancel', stop, true);
        document.removeEventListener('mouseover', onMouseOver, true);
        document.removeEventListener('contextmenu', onContextMenu, true);
    };
};
