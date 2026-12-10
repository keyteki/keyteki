const defaultOptionSettings = {
    orderForcedAbilities: false,
    confirmOneClick: true,
    useHalfSizedCards: false,
    showAccolades: true,
    emailUpdates: true
};

const defaultSettings = {
    cardSize: 'normal',
    background: 'Brobnar'
};

function getUserWithDefaultsSet(user) {
    const userToReturn = user;

    if (!userToReturn) {
        return userToReturn;
    }

    userToReturn.settings = Object.assign({}, defaultSettings, userToReturn.settings);
    userToReturn.settings.optionSettings = Object.assign(
        {},
        defaultOptionSettings,
        userToReturn.settings.optionSettings
    );
    userToReturn.permissions = Object.assign({}, userToReturn.permissions);
    if (!userToReturn.blockList) {
        userToReturn.blockList = [];
    }

    return userToReturn;
}

module.exports = {
    DefaultSettings: defaultSettings,
    getUserWithDefaultsSet: getUserWithDefaultsSet
};
