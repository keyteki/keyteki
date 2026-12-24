const express = require('express');
const app = express();
const ConfigService = require('./services/ConfigService');
const passport = require('passport');
const logger = require('./log.js');
const api = require('./api');
const fs = require('fs');
const path = require('path');
const http = require('http');

const passportJwt = require('passport-jwt');
const Sentry = require('@sentry/node');

const JwtStrategy = passportJwt.Strategy;
const ExtractJwt = passportJwt.ExtractJwt;

const UserService = require('./services/UserService.js');
const { securityHeaders } = require('./securityHeaders.js');

class Server {
    constructor(isDeveloping) {
        this.configService = new ConfigService();

        this.userService = new UserService(this.configService);
        this.isDeveloping = isDeveloping;
        this.server = http.Server(app);
    }

    async init(options) {
        if (!this.isDeveloping) {
            Sentry.init({
                dsn: this.configService.getValue('sentryDsn'),
                release: process.env.VERSION || 'Local build',
                environment: process.env.NODE_ENV || 'production',
                integrations: [Sentry.expressIntegration({ app })],
                // Sentry 11 collects request bodies, cookies and user details unless told not to
                dataCollection: {
                    userInfo: false,
                    cookies: false,
                    httpBodies: [],
                    urlQueryParams: false
                }
            });
        }

        const opts = {};
        opts.jwtFromRequest = ExtractJwt.fromAuthHeaderAsBearerToken();
        opts.secretOrKey = this.configService.getValue('secret');

        passport.use(
            new JwtStrategy(opts, (jwtPayload, done) => {
                this.userService
                    .getUserById(jwtPayload.id)
                    .then((user) => {
                        if (user && !user.disabled) {
                            return done(null, user.getWireSafeDetails());
                        }

                        return done(null, false);
                    })
                    .catch((err) => {
                        return done(err, false);
                    });
            })
        );
        app.use(passport.initialize());

        app.get('/health', (req, res) => {
            res.json({ status: 'ok' });
        });

        // Only trust the X-Forwarded-* headers added by our own reverse proxy (Traefik), so clients
        // can't spoof their IP address to get around bans and rate limits
        app.set('trust proxy', this.configService.getValueForSection('lobby', 'trustProxy') ?? 1);

        app.use(
            securityHeaders({
                isDeveloping: this.isDeveloping,
                sentryDsn: this.configService.getValue('sentryDsn')
            })
        );

        app.use(express.json({ limit: '5mb' }));
        app.use(express.urlencoded({ extended: false }));
        // Express 5 leaves req.body undefined when nothing was parsed, and handlers read its fields directly
        app.use((req, res, next) => {
            req.body ??= {};
            next();
        });

        api.init(app, options);

        app.use(express.static(__dirname + '/../public'));
        if (!this.isDeveloping) {
            app.use(express.static(__dirname + '/../dist'));
        }

        if (this.isDeveloping) {
            const { createViteMiddleware } = await import('./vite-dev.mjs');
            const { vite, templatePath } = await createViteMiddleware({
                root: path.join(__dirname, '..')
            });

            app.use(vite.middlewares);

            app.get('/{*splat}', async (req, res, next) => {
                try {
                    const url = req.originalUrl;
                    const template = fs.readFileSync(templatePath, 'utf-8');
                    const html = await vite.transformIndexHtml(url, template);
                    res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
                } catch (err) {
                    vite.ssrFixStacktrace(err);
                    next(err);
                }
            });
        } else {
            app.get('/{*splat}', (req, res) => {
                res.sendFile(path.join(__dirname, '..', 'dist', 'index.html'));
            });
        }

        if (!this.isDeveloping) {
            Sentry.setupExpressErrorHandler(app);
        }

        // Define error middleware last
        app.use(function (err, req, res, next) {
            logger.error(err);

            if (!res.headersSent && req.xhr) {
                return res.status(500).send({ success: false });
            }

            next(err);
        });

        return this.server;
    }

    run() {
        const port =
            process.env.PORT || this.configService.getValueForSection('lobby', 'port') || 4000;

        this.server.listen(port, '0.0.0.0', function onStart(err) {
            if (err) {
                logger.error(err);
            }

            logger.info(
                `==> ?? Listening on port ${port}. Open up http://0.0.0.0:${port}/ in your browser.`
            );
        });
    }

    serializeUser(user, done) {
        if (user) {
            done(null, user.id);
        }
    }
}

module.exports = Server;
