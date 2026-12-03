import { createGameChannel } from '../../client/redux/middleware/gameChannel.js';
import { serverWait } from '../../client/Components/GameBoard/serverWait.js';

vi.mock('../../client/flip.js', () => ({ captureCards: () => {} }));

const board = (extra = {}) => ({
    players: {
        me: {
            promptId: 'p1',
            cardPiles: { hand: [{ uuid: 'a', canPlay: true }, { uuid: 'b' }] }
        }
    },
    ...extra
});

describe('game channel', function () {
    let sent;
    let shown;
    let channel;

    beforeEach(function () {
        sent = [];
        shown = undefined;
        const store = {
            getState: () => ({
                account: { user: { username: 'me' } },
                lobby: { currentGame: shown }
            }),
            dispatch: (action) => {
                shown = action.payload.args[0];
            }
        };
        channel = createGameChannel({ store, emit: (...args) => sent.push(args) });
        channel.reset();
        channel.receive(board({ handledMessages: 0 }));
    });

    it('sends the open prompt with card clicks and drops, and nothing else', function () {
        channel.send('cardClicked', ['a']);
        channel.send('drop', ['a', 'hand', 'discard']);
        channel.send('chat', ['hi']);

        expect(sent).toEqual([
            ['cardClicked', 'a', 'p1'],
            ['drop', 'a', 'hand', 'discard', 'p1'],
            ['chat', 'hi']
        ]);
    });

    it('presses a card until the server has handled the click', function () {
        channel.send('cardClicked', ['a']);
        expect(shown.players.me.cardPiles.hand[0].pressed).toBe(true);

        channel.receive(board({ handledMessages: 1 }));
        expect(shown.players.me.cardPiles.hand[0].pressed).toBeUndefined();
    });

    it('sends a second click on the same card only once the first is answered', function () {
        channel.send('cardClicked', ['a']);
        channel.send('cardClicked', ['a']);
        expect(sent).toHaveLength(1);

        channel.receive(board({ handledMessages: 1 }));
        channel.send('cardClicked', ['a']);
        expect(sent).toHaveLength(2);
    });

    it('settles everything on a state from a game node that does not count', function () {
        channel.send('cardClicked', ['a']);
        channel.receive(board());

        expect(serverWait.oldest()).toBeNull();
        expect(shown.players.me.cardPiles.hand[0].pressed).toBeUndefined();
    });

    it('waits on a counting game node, but never on one that does not count', function () {
        channel.send('chat', ['hi']);
        expect(serverWait.oldest()).not.toBeNull();

        channel.receive(board());
        channel.send('chat', ['hi']);
        expect(serverWait.oldest()).toBeNull();
    });
});
