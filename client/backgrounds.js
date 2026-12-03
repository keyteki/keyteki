import { Constants } from './constants';
import BlankBg from './assets/img/bgs/blank.png';
import KeyforgeBg from './assets/img/bgs/keyforge.png';
import MassMutationBg from './assets/img/bgs/massmutation.png';

export const DefaultBackground = 'Brobnar';

export const BuiltInBackgrounds = [
    { name: 'none', label: 'none', imageUrl: BlankBg },
    ...Constants.Houses.map((house, index) => ({
        name: Constants.HousesNames[index],
        label: house,
        imageUrl: Constants.HouseBgPaths[house]
    })),
    { name: 'massmutation', label: 'Mass Mutation', imageUrl: MassMutationBg }
];

export const boardBackgroundUrl = (settings) => {
    if (settings?.background === 'custom' && settings.customBackgroundUrl) {
        return settings.customBackgroundUrl;
    }

    return (
        BuiltInBackgrounds.find((background) => background.name === settings?.background)
            ?.imageUrl ?? KeyforgeBg
    );
};
