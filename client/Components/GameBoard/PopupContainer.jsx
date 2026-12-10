import React, { createContext, useContext } from 'react';

import BoardSheet from './Adaptive/BoardSheet';
import MovablePanel from './MovablePanel';

export const PopupHostContext = createContext('panel');

export const usePopupHost = () => useContext(PopupHostContext);

const PopupContainer = (props) =>
    usePopupHost() === 'sheet' ? <BoardSheet {...props} /> : <MovablePanel {...props} />;

export default PopupContainer;
