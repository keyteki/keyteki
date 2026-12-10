import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useIsDragging } from '../dragStore';
import { sheetStore, slideTime, useSheetState } from './sheetStore';

const ignoreEvent = { preventDefault: () => {}, stopPropagation: () => {} };

let parking = null;
const parkingSpot = () => {
    if (!parking?.isConnected) {
        parking = document.createElement('div');
        parking.style.cssText =
            'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(parking);
    }
    return parking;
};

// A pile's popup, drawn in its owner's sheet rather than a panel of its own
const BoardSheet = ({ name, side, title, playerName, group, onCloseClick, children }) => {
    const sheetId = `${playerName}:${name}`;
    const key = playerName ?? `side:${side}`;
    const closeRef = useRef(onCloseClick);
    closeRef.current = onCloseClick;
    const details = { side, name, title, playerName, group };
    const detailsRef = useRef(details);
    detailsRef.current = details;
    const { sheets, contentNodes } = useSheetState();
    const active = sheets[key];
    const contentNode = contentNodes[key];

    useLayoutEffect(() => {
        sheetStore.show({
            id: sheetId,
            key,
            ...detailsRef.current,
            close: () => closeRef.current?.(ignoreEvent)
        });
        return () => sheetStore.hide(sheetId);
    }, [sheetId, key]);

    useLayoutEffect(() => {
        sheetStore.update(sheetId, { side, title });
    }, [sheetId, side, title]);

    const shownNow = active?.id === sheetId;

    // A card carried out of this pile while another pile opens keeps its element in the page, parked out of sight, as
    // the touch that carries it is tied to that element
    const dragging = useIsDragging();
    const [carrying, setCarrying] = useState(false);
    useLayoutEffect(() => {
        if (!dragging) {
            setCarrying(false);
        } else if (shownNow) {
            setCarrying(true);
        }
    }, [dragging, shownNow]);

    const [holder] = useState(() => document.createElement('div'));
    const placement = contentNode && shownNow ? 'sheet' : carrying ? 'parked' : null;
    useLayoutEffect(() => {
        if (placement === 'sheet') {
            contentNode.appendChild(holder);
        } else if (placement === 'parked') {
            parkingSpot().appendChild(holder);
        }
    }, [placement, contentNode, holder]);
    // Left in place as the sheet slides away, then taken out
    useEffect(() => {
        if (placement) {
            return;
        }
        const timer = setTimeout(() => holder.remove(), slideTime);
        return () => clearTimeout(timer);
    }, [placement, holder]);
    useEffect(() => () => holder.remove(), [holder]);

    return placement ? createPortal(children, holder) : null;
};

export default BoardSheet;
