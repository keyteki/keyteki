const passport = require('passport');

const BanlistService = require('../services/BanlistService');
const { wrapAsync } = require('../util');

const banlistService = new BanlistService();

module.exports.init = function (server) {
    server.get(
        '/api/banlist',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user.permissions || !req.user.permissions.canManageBanlist) {
                return res.status(403).send({ message: 'Forbidden' });
            }

            const banlist = await banlistService.getBanList();

            return res.send({ success: true, banlist: banlist });
        })
    );

    server.post(
        '/api/banlist',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user.permissions || !req.user.permissions.canManageBanlist) {
                return res.status(403).send({ message: 'Forbidden' });
            }

            let entry = await banlistService.getEntryByIp(req.body.ip);
            if (entry) {
                return res.status(400).send({ success: false, message: 'Already exists' });
            }

            entry = {
                ip: req.body.ip,
                userId: req.user.id
            };

            banlistService
                .addBanlistEntry(entry)
                .then((ip) => {
                    ip.user = req.user.username;

                    res.send({ success: true, entry: ip });
                })
                .catch(() => {
                    return res.send({
                        success: false,
                        message: 'An error occurred adding the banlist entry'
                    });
                });
        })
    );

    server.delete(
        '/api/banlist/:id',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            if (!req.user.permissions || !req.user.permissions.canManageBanlist) {
                return res.status(403).send({ message: 'Forbidden' });
            }

            const entry = await banlistService.deleteBanlistEntry(req.params.id);
            if (!entry) {
                return res.status(404).send({ success: false, message: 'Not found' });
            }

            return res.send({ success: true, id: entry.id });
        })
    );
};
