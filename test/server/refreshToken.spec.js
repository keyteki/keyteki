const account = require('../../server/api/account');

describe('Refreshing a login token', function () {
    beforeEach(function () {
        this.routes = {};
        const route =
            (method) =>
            (path, ...handlers) => {
                this.routes[`${method} ${path}`] = handlers[handlers.length - 1];
            };
        const server = new Proxy({}, { get: (target, method) => route(method) });

        this.userService = { getFullUserByUsername: vi.fn() };
        account.init(server, { userService: this.userService });

        this.refresh = async () => {
            const res = { send: vi.fn() };
            const next = vi.fn();
            this.routes['post /api/account/token'](
                { body: { token: { username: 'player1', id: 1, token: 'secret' } } },
                res,
                next
            );
            await vi.waitFor(() =>
                expect(res.send.mock.calls.length + next.mock.calls.length).toBe(1)
            );
            return { res, next };
        };
    });

    it('fails with an error, rather than turning the token down, when the user cannot be looked up', async function () {
        this.userService.getFullUserByUsername.mockRejectedValue(new Error('database restarting'));

        const { res, next } = await this.refresh();

        expect(this.userService.getFullUserByUsername).toHaveBeenCalledWith('player1', {
            throwOnError: true
        });
        expect(next).toHaveBeenCalledWith(expect.any(Error));
        expect(res.send).not.toHaveBeenCalled();
    });

    it('turns the token down for a user that does not exist', async function () {
        this.userService.getFullUserByUsername.mockResolvedValue(null);

        const { res } = await this.refresh();

        expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });
});
