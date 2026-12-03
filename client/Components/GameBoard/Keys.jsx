import React, { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { gameSendMessage } from '../../redux/socketActions';
import { motionOff } from '../../flip';

export const KeyImages = {};
const KeyColours = ['red', 'blue', 'yellow'];
for (const colour of KeyColours) {
    KeyImages[colour] = {
        forged: new URL(`../../assets/img/forgedkey${colour}.png`, import.meta.url).href,
        unforged: new URL(`../../assets/img/unforgedkey${colour}.png`, import.meta.url).href
    };
}

const forge = [
    { scale: 1, filter: 'drop-shadow(0 0 0 transparent)' },
    { scale: 1.6, filter: 'drop-shadow(0 0 8px var(--brand))', offset: 0.35 },
    { scale: 1, filter: 'drop-shadow(0 0 0 transparent)' }
];

const Keys = ({ keys, manualMode }) => {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const images = useRef({});
    const forged = KeyColours.filter((colour) => keys[colour]).join();
    const wasForged = useRef(forged);

    useLayoutEffect(() => {
        const before = wasForged.current.split(',');
        wasForged.current = forged;
        if (motionOff()) {
            return;
        }
        for (const colour of forged.split(',').filter(Boolean)) {
            if (!before.includes(colour)) {
                images.current[colour]?.animate(forge, { duration: 700, easing: 'ease-out' });
            }
        }
    }, [forged]);

    let keysToRender = [...KeyColours]
        .sort((a, b) => {
            if (keys[a] === keys[b]) {
                return 0;
            }

            return keys[a] ? -1 : 1;
        })
        .map((colour) => {
            return (
                <img
                    ref={(node) => {
                        images.current[colour] = node;
                    }}
                    className={
                        keys[colour] && KeyImages[colour].forged ? 'forged-key' : 'unforged-key'
                    }
                    key={`key ${colour}`}
                    src={keys[colour] ? KeyImages[colour].forged : KeyImages[colour].unforged}
                    onClick={() => {
                        if (manualMode) {
                            dispatch(gameSendMessage('modifyKey', colour, keys[colour]));
                        }
                    }}
                    title={t('Forged Key')}
                />
            );
        });

    return (
        <div className='state' data-keys=''>
            {keysToRender}
        </div>
    );
};

export default Keys;
