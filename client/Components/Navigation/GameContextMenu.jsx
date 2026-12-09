import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from '../Site/ConfirmDialog';
import { gameCloseRequested, gameSendMessage } from '../../redux/socketActions';

const isGameActive = (currentGame, user) => {
    if (!currentGame || !user || currentGame.winner) {
        return false;
    }
    const thisPlayer = currentGame.players[user.username] || Object.values(currentGame.players)[0];
    const otherPlayer = Object.values(currentGame.players).find(
        (player) => player.name !== thisPlayer.name
    );
    return !!otherPlayer && !otherPlayer.disconnected && !otherPlayer.left && !otherPlayer.inactive;
};

export const useGameExit = () => {
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const user = useSelector((state) => state.account.user);
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const [confirmLeave, setConfirmLeave] = useState(false);
    const spectating = !currentGame?.players[user?.username];

    const leave = () => {
        dispatch(gameSendMessage('leavegame'));
        dispatch(gameCloseRequested());
    };

    return {
        spectating,
        concede: () => dispatch(gameSendMessage('concede')),
        requestLeave: () => {
            if (!spectating && isGameActive(currentGame, user)) {
                setConfirmLeave(true);
                return;
            }
            leave();
        },
        confirmDialog: (
            <ConfirmDialog
                isOpen={confirmLeave}
                onOpenChange={setConfirmLeave}
                isDestructive
                message={t(
                    'Your game is not finished. If you leave you will concede the game. Are you sure you want to leave?'
                )}
                onOk={() => {
                    dispatch(gameSendMessage('concede'));
                    leave();
                }}
            />
        )
    };
};

const GameContextMenu = ({ mobile = false }) => {
    const currentGame = useSelector((state) => state.lobby.currentGame);
    const { t } = useTranslation();
    const [showPopup, setShowPopup] = useState(false);
    const { spectating, concede, requestLeave, confirmDialog } = useGameExit();

    const itemClass =
        'cursor-pointer whitespace-nowrap font-medium text-gold transition-colors hover:text-ink';

    if (!currentGame || !currentGame.started) {
        return null;
    }

    return (
        <div className={mobile ? 'flex flex-col items-start gap-4' : 'flex items-center gap-4'}>
            <div
                className='relative'
                onMouseEnter={() => !mobile && setShowPopup(true)}
                onMouseLeave={() => !mobile && setShowPopup(false)}
            >
                <button
                    type='button'
                    className={itemClass}
                    onClick={() => mobile && setShowPopup((open) => !open)}
                >
                    {t('{{users}} spectators', { users: currentGame.spectators.length })}
                </button>
                {showPopup && currentGame.spectators.length > 0 && (
                    <ul
                        className={
                            mobile
                                ? 'mt-2 text-sm text-ink-dim'
                                : 'absolute left-0 top-full z-50 mt-2 min-w-30 border border-gold-line bg-panel px-3 py-2 text-sm text-ink'
                        }
                    >
                        {currentGame.spectators.map((spectator) => (
                            <li key={spectator.id}>{spectator.name}</li>
                        ))}
                    </ul>
                )}
            </div>
            {!spectating && (
                <button type='button' className={itemClass} onClick={concede}>
                    {t('Concede')}
                </button>
            )}
            <button type='button' className={itemClass} onClick={requestLeave}>
                {t('Leave Game')}
            </button>
            {confirmDialog}
        </div>
    );
};

export default GameContextMenu;
