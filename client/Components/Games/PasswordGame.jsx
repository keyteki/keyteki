import { Button, Spinner } from '@heroui/react';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import { lobbyActions } from '../../redux/slices/lobbySlice';
import { lobbySendMessage } from '../../redux/socketActions';
import Dialog from '../Site/Dialog';
import Field from '../Site/Field';
import Notice from '../Site/Notice';

const PasswordGame = () => {
    const { t } = useTranslation();
    const passwordError = useSelector((state) => state.lobby.passwordError);
    const passwordGame = useSelector((state) => state.lobby.passwordGame);
    const passwordJoinType = useSelector((state) => state.lobby.passwordJoinType);
    const isPending = useSelector((state) => !!state.lobby.pendingAction);
    const [password, setPassword] = useState('');
    const dispatch = useDispatch();

    useEffect(() => {
        if (passwordGame) {
            setPassword('');
        }
    }, [passwordGame]);

    if (!passwordGame) {
        return null;
    }

    const onJoin = () => {
        dispatch(
            lobbyActions.pendingActionStarted({ kind: passwordJoinType, gameId: passwordGame.id })
        );
        dispatch(
            lobbySendMessage(
                passwordJoinType === 'Join' ? 'joingame' : 'watchgame',
                passwordGame.id,
                password
            )
        );
    };

    const cancel = () => dispatch(lobbyActions.cancelPasswordJoin());

    return (
        <Dialog
            isOpen
            onOpenChange={(isOpen) => !isOpen && cancel()}
            title={passwordGame.name}
            size='sm'
            footer={
                <div className='flex justify-end gap-2'>
                    <Button variant='tertiary' onPress={cancel}>
                        {t('Cancel')}
                    </Button>
                    <Button variant='primary' isPending={isPending} onPress={onJoin}>
                        {isPending && <Spinner color='current' size='sm' />}
                        <span className='contents'>{t(passwordJoinType)}</span>
                    </Button>
                </div>
            }
        >
            <form
                className='flex flex-col gap-4'
                onSubmit={(event) => {
                    event.preventDefault();
                    onJoin();
                }}
            >
                {passwordError && <Notice kind='error'>{t(passwordError)}</Notice>}
                <Field
                    autoFocus
                    label={t('Enter the password')}
                    type='password'
                    value={password}
                    onValueChange={setPassword}
                    autoComplete='off'
                    data-1p-ignore='true'
                    data-lpignore='true'
                    data-bwignore='true'
                    data-form-type='other'
                />
            </form>
        </Dialog>
    );
};

PasswordGame.displayName = 'PasswordGame';

export default PasswordGame;
