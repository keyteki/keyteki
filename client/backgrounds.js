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

    // Older settings may name a house by its id, or the blank background as blank
    const name = settings?.background === 'blank' ? 'none' : settings?.background;
    const house = Constants.Houses.indexOf(name);
    const wanted = house >= 0 ? Constants.HousesNames[house] : name;
    return (
        BuiltInBackgrounds.find((background) => background.name === wanted)?.imageUrl ?? KeyforgeBg
    );
};
