const bcrypt = require('bcrypt');
const account = require('../../server/api/account');

describe('Deleting an account', function () {
    beforeEach(function () {
        this.routes = {};
        const route =
            (method) =>
            (path, ...handlers) => {
                this.routes[`${method} ${path}`] = handlers[handlers.length - 1];
            };
        const server = new Proxy({}, { get: (target, method) => route(method) });

        this.userService = {
            getFullUserByUsername: vi.fn(async (username) => ({
                username,
                password: bcrypt.hashSync('right-password', 4)
            })),
            anonymizeUser: vi.fn()
        };
        account.init(server, { userService: this.userService });

        this.deleteAccount = async (username, password, ip) => {
            const res = { send: vi.fn(), status: vi.fn() };
            res.status.mockReturnValue(res);
            const next = vi.fn();
            this.routes['post /api/account/:username/delete'](
                { params: { username }, user: { username }, body: { password }, ip },
                res,
                next
            );
            await vi.waitFor(() =>
                expect(res.send.mock.calls.length + next.mock.calls.length).toBe(1)
            );
            return res.send.mock.calls[0][0];
        };
    });

    it('deletes the account with the right password', async function () {
        const result = await this.deleteAccount('player1', 'right-password', '10.0.0.1');

        expect(result).toEqual({ success: true });
        expect(this.userService.anonymizeUser).toHaveBeenCalled();
    });

    it('stops checking passwords for an account after too many wrong ones', async function () {
        for (let i = 0; i < 10; i++) {
            await this.deleteAccount('player2', 'wrong-password', `10.0.1.${i}`);
        }

        const result = await this.deleteAccount('player2', 'right-password', '10.0.1.99');

        expect(result.success).toBe(false);
        expect(result.message).toMatch(/Too many failed password attempts/);
        expect(this.userService.anonymizeUser).not.toHaveBeenCalled();
    });

    it('clears earlier failures from the address once the password is right', async function () {
        for (let i = 0; i < 9; i++) {
            await this.deleteAccount('player4', 'wrong-password', '10.0.3.1');
        }
        await this.deleteAccount('player4', 'right-password', '10.0.3.1');
        await this.deleteAccount('player5', 'wrong-password', '10.0.3.1');

        const result = await this.deleteAccount('player5', 'wrong-password', '10.0.3.1');

        expect(result.message).toBe('Invalid username/password');
    });

    it('stops checking passwords from an address after too many wrong ones', async function () {
        for (let i = 0; i < 10; i++) {
            await this.deleteAccount(`player3-${i}`, 'wrong-password', '10.0.2.1');
        }

        const result = await this.deleteAccount('player3-99', 'right-password', '10.0.2.1');

        expect(result.success).toBe(false);
        expect(this.userService.anonymizeUser).not.toHaveBeenCalled();
    });
});
