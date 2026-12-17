export const isChatMessage = (message) => message?.type === 'chat';

export const isFromBlockedUser = (message, blockedNames) =>
    isChatMessage(message) && !!message.from && blockedNames.has(message.from.toLowerCase());
