import reducer, { userActions } from '../../client/redux/slices/userSlice.js';

describe('blockedFormerNames', function () {
    it('keeps every earlier name of a blocked player who is renamed more than once', function () {
        let state = reducer(undefined, { type: 'init' });
        state = reducer(state, userActions.blockedPlayerRenamed({ from: 'rude', to: 'nicer' }));
        state = reducer(state, userActions.blockedPlayerRenamed({ from: 'nicer', to: 'nicest' }));

        expect(state.blockedFormerNames).toEqual({ nicest: ['nicer', 'rude'] });
    });
});
