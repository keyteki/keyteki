const EventEmitter = require('events');
const { spawnSync } = require('child_process');

const config = require('config');
const logger = require('../log.js');
const RedisClientFactory = require('../services/RedisClientFactory');
const { detectBinary } = require('../util');

const CardRetryDelay = 5000;

class GameSocket extends EventEmitter {
    /**
     * @param {import("../services/ConfigService.js")} configService
     * @param {string} listenAddress
     * @param {string} protocol
     * @param {string} version
     */
    constructor(configService, listenAddress, protocol, version) {
        super();

        this.configService = configService;
        this.listenAddress = listenAddress;
        this.protocol = protocol;
        this.version = version;
        this.isDraining = false;

        this.nodeName = process.env.SERVER || configService.getValueForSection('gameNode', 'name');

        const factory = new RedisClientFactory(configService);
        this.subscriber = factory.createClient();
        this.publisher = factory.createClient();
        this.redis = factory.createClient();

        this.hasCardData = false;
        this.isLoadingCards = false;
        this.isCardReloadPending = false;

        this.subscriber
            .connect()
            .then(() => {
                return Promise.all([
                    this.subscriber.subscribe(this.nodeName, this.onMessage.bind(this)),
                    this.subscriber.subscribe('allnodes', this.onMessage.bind(this)),
                    this.subscriber.subscribe('carddata:updated', () => {
                        logger.info('Card data updated, reloading cards');
                        this.loadCards();
                    })
                ]);
            })
            .then(() => {
                // Subscribed first so an update published during the first read isn't missed
                this.loadCards();
                this.onConnect('allnodes');
            });

        this.publisher.connect();
        this.redis.connect();
    }

    async loadCards() {
        if (this.isLoadingCards) {
            this.isCardReloadPending = true;
            return;
        }

        this.isLoadingCards = true;

        do {
            this.isCardReloadPending = false;
            await this.readCardsUntilFound();
        } while (this.isCardReloadPending);

        this.isLoadingCards = false;

        if (!this.hasCardData) {
            this.hasCardData = true;
            logger.info('Card data loaded');
            this.emit('onGameSync', this.onGameSync.bind(this));
        }
    }

    async readCardsUntilFound() {
        for (;;) {
            try {
                const cards = await this.redis.get('cards');
                if (cards) {
                    this.emit('onCardData', JSON.parse(cards));
                    return;
                }

                logger.error('No cards found in redis, asking the lobby to restore them');
                this.publisher.publish('carddata:missing', '');
            } catch (err) {
                logger.error('Error loading cards from redis, retrying', err);
            }

            await new Promise((resolve) => setTimeout(resolve, CardRetryDelay));
        }
    }

    send(command, arg) {
        let data = '';

        try {
            data = JSON.stringify({
                command: command,
                arg: arg,
                identity: this.nodeName
            });
        } catch (err) {
            logger.error('Failed to stringify node data', err);
            for (const obj of Object.values(detectBinary(arg))) {
                logger.error(`Path: ${obj.path}, Type: ${obj.type}`);
            }

            return;
        }

        this.publisher.publish('nodemessage', data);
    }

    onConnect(channel) {
        if (channel === 'allnodes') {
            this.emit('onGameSync', this.onGameSync.bind(this));
        }
    }

    onGameSync(games) {
        // Without card data the lobby would send this node games it can't run
        if (!this.hasCardData) {
            return;
        }

        const helloData = {
            maxGames: this.isDraining ? 0 : config.maxGames,
            version: this.version,
            port:
                process.env.NODE_ENV === 'production'
                    ? 80
                    : process.env.PORT || config.gameNode.socketioPort,
            protocol: this.protocol,
            games: games,
            draining: this.isDraining
        };

        if (this.listenAddress) {
            helloData.address = this.listenAddress;
        }

        this.send('HELLO', helloData);
    }

    setDraining(draining) {
        if (this.isDraining !== draining) {
            this.isDraining = draining;
            logger.info(`Node draining status changed to: ${draining}`);

            this.emit('onGameSync', this.onGameSync.bind(this));
        }
    }

    /**
     * @param {string} channel
     * @param {string} msg
     */
    onMessage(msg, channel) {
        if (channel !== 'allnodes' && channel !== this.nodeName) {
            logger.warn(`Message '${msg}' received for unknown channel ${channel}`);
            return;
        }

        let message;
        try {
            message = JSON.parse(msg);
        } catch (err) {
            logger.info(
                `Error decoding redis message. Channel ${channel}, message '${msg}' %o`,
                err
            );
            return;
        }

        switch (message.command) {
            case 'PING':
                this.send('PONG');
                break;
            case 'STARTGAME':
                this.emit('onStartGame', message.arg);
                break;
            case 'SPECTATOR':
                this.emit('onSpectator', message.arg.game, message.arg.user);
                break;
            case 'CONNECTFAILED':
                this.emit('onFailedConnect', message.arg.gameId, message.arg.username);
                break;
            case 'CLOSEGAME':
                this.emit('onCloseGame', message.arg.gameId);
                break;
            case 'RESTART':
                logger.error('Got told to restart, executing pm2 restart..');
                spawnSync('pm2', ['restart', this.nodeName]);
                break;
            case 'REMOVESPECTATOR':
                this.emit('onRemoveSpectator', message.arg.gameId, message.arg.username);
                break;
            case 'CHATBAN':
                this.emit('onChatBan', message.arg.username, message.arg.chatBanned);
                break;
            case 'REPORTRESULT':
                this.emit('onReportResult', message.arg);
                break;
            case 'LOBBYHELLO':
                this.emit('onGameSync', this.onGameSync.bind(this));
                break;
        }
    }
}

module.exports = GameSocket;
