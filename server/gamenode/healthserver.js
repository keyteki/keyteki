const http = require('http');
const logger = require('../log.js');

const LoopbackAddresses = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

class HealthServer {
    constructor(gameServer, port = 9000) {
        this.gameServer = gameServer;
        this.port = port;
        this.isDraining = false;
        this.server = null;
        this.drainCheckInterval = null;

        this.setupSignalHandlers();
    }

    setupSignalHandlers() {
        // In scenario dev mode the CLI owns the lifecycle and sends SIGINT
        // when the user wants to exit. Skip the graceful drain — there's a
        // permanent scenario game that will keep the drain spinning forever.
        if (process.env.SCENARIO) {
            return;
        }
        process.on('SIGTERM', () => {
            logger.info('Received SIGTERM - starting graceful shutdown');
            this.startDraining();
            this.exitWhenEmpty();
        });
    }

    startDraining() {
        if (this.isDraining) {
            return;
        }

        this.isDraining = true;
        logger.info('Node is now draining - will not accept new games');

        if (this.gameServer && this.gameServer.gameSocket) {
            this.gameServer.gameSocket.setDraining(true);
        }
    }

    exitWhenEmpty() {
        if (this.drainCheckInterval) {
            return;
        }

        this.drainCheckInterval = setInterval(() => {
            const numGames = this.getNumGames();
            logger.info(`Draining: ${numGames} games still active`);

            if (numGames === 0) {
                logger.info('All games finished. Shutting down now.');
                clearInterval(this.drainCheckInterval);
                process.exit(0);
            }
        }, 10000);

        setTimeout(
            () => {
                logger.warn('Drain timeout (90 minutes) exceeded. Forcing shutdown.');
                clearInterval(this.drainCheckInterval);
                process.exit(1);
            },
            90 * 60 * 1000
        );
    }

    start() {
        this.server = http.createServer((req, res) => {
            const url = req.url;

            if (url === '/health/alive') {
                this.handleAlive(res);
            } else if (url === '/health/ready') {
                this.handleReady(res);
            } else if (url === '/health/games') {
                this.handleGames(res);
            } else if (url === '/health/drain' && req.method === 'POST') {
                this.handleDrain(req, res);
            } else {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('Not Found');
            }
        });

        this.server.listen(this.port, () => {
            logger.info(`Health check server listening on port ${this.port}`);
        });
    }

    handleAlive(res) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
            JSON.stringify({
                status: 'alive',
                uptime: process.uptime()
            })
        );
    }

    handleReady(res) {
        const hasCardData = !!this.gameServer?.gameSocket?.hasCardData;
        const isReady = hasCardData && !this.isDraining;
        const statusCode = isReady ? 200 : 503;

        res.writeHead(statusCode, { 'Content-Type': 'application/json' });
        res.end(
            JSON.stringify({
                ready: isReady,
                draining: this.isDraining,
                hasCardData: hasCardData,
                numGames: this.getNumGames()
            })
        );
    }

    handleDrain(req, res) {
        // The health port is open to the cluster; the deploy calls this through kubectl exec
        if (!LoopbackAddresses.includes(req.socket.remoteAddress)) {
            res.writeHead(403, { 'Content-Type': 'text/plain' });
            res.end('Forbidden');
            return;
        }

        this.startDraining();

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ draining: true, numGames: this.getNumGames() }));
    }

    handleGames(res) {
        const numGames = this.getNumGames();

        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end(String(numGames));
    }

    getNumGames() {
        if (!this.gameServer || !this.gameServer.games) {
            return 0;
        }
        return Object.keys(this.gameServer.games).length;
    }

    stop() {
        if (this.drainCheckInterval) {
            clearInterval(this.drainCheckInterval);
        }
        if (this.server) {
            this.server.close();
        }
    }
}

module.exports = HealthServer;
