import { pilesOf, sheetStore } from '../../client/Components/GameBoard/Adaptive/sheetStore.js';
import { findSpectators } from '../../client/Components/GameBoard/Adaptive/SpectatorList.jsx';

describe('sheetStore', function () {
    it('lists a player’s piles in board order', function () {
        const piles = ['purged', 'discard', 'deck', 'archives'].map((source) => ({
            id: `me:${source}`,
            player: 'me',
            source
        }));
        piles.push({ id: 'them:discard', player: 'them', source: 'discard' });

        expect(pilesOf(piles, 'me').map((pile) => pile.source)).toEqual([
            'deck',
            'discard',
            'archives',
            'purged'
        ]);
    });

    it('closes the pile a sheet showed when another opens in it', function () {
        const closed = [];
        sheetStore.show({ id: 'me:discard', key: 'me', close: () => closed.push('discard') });
        sheetStore.show({ id: 'me:archives', key: 'me', close: () => closed.push('archives') });

        expect(closed).toEqual(['discard']);
        sheetStore.hide('me:archives');
    });
});

describe('findSpectators', function () {
    const spectators = [{ name: 'Alice' }, { name: 'bob' }, { name: 'Malice' }];

    it('finds spectators by part of their name, in any case', function () {
        expect(findSpectators(spectators, ' ALI ').map((spectator) => spectator.name)).toEqual([
            'Alice',
            'Malice'
        ]);
    });

    it('lists everyone for an empty search', function () {
        expect(findSpectators(spectators, '')).toBe(spectators);
    });
});
