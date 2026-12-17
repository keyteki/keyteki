const redis = require('redis');
const logger = require('../log.js');

// A missing key compares equal to an empty expected value
const CompareAndSetScript = `
local current = redis.call('GET', KEYS[1])
if (current or '') ~= ARGV[1] then
    return 0
end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`;

class RedisClientFactory {
    constructor(configService) {
        this.configService = configService;
        const rawPrefix = configService.getValue('redisKeyPrefix') || '';
        this.prefix = rawPrefix ? rawPrefix + ':' : '';
    }

    createClient() {
        const client = redis.createClient({
            url: this.configService.getValue('redisUrl'),
            // node-redis 6 rejects queued commands after 5s; keep them queued until Redis is back
            commandOptions: { timeout: undefined }
        });

        // node-redis only keeps retrying a failed connection if something is listening for 'error'
        client.on('error', (err) => logger.error('Redis error: ', err));

        return this.wrapClient(client);
    }

    wrapClient(client) {
        const prefix = this.prefix;
        const originalGet = client.get.bind(client);
        const originalSet = client.set.bind(client);
        const originalPublish = client.publish.bind(client);
        const originalSubscribe = client.subscribe.bind(client);

        client.get = async function (key) {
            return originalGet(prefix + key);
        };

        client.set = async function (key, value, options) {
            return originalSet(prefix + key, value, options);
        };

        const originalKeys = client.keys.bind(client);
        const originalDel = client.del.bind(client);

        client.keys = async function (pattern) {
            const keys = await originalKeys(prefix + pattern);

            return keys.map((key) => (key.startsWith(prefix) ? key.substring(prefix.length) : key));
        };

        client.del = async function (keys) {
            return originalDel(
                Array.isArray(keys) ? keys.map((key) => prefix + key) : prefix + keys
            );
        };

        client.compareAndSet = async function (key, expected, value) {
            const result = await client.eval(CompareAndSetScript, {
                keys: [prefix + key],
                arguments: [expected ?? '', value]
            });

            return result === 1;
        };

        client.publish = async function (channel, message) {
            return originalPublish(prefix + channel, message);
        };

        client.subscribe = async function (channel, listener) {
            const wrappedListener = (message, originalChannel) => {
                const unprefixedChannel = originalChannel.startsWith(prefix)
                    ? originalChannel.substring(prefix.length)
                    : originalChannel;
                listener(message, unprefixedChannel);
            };
            return originalSubscribe(prefix + channel, wrappedListener);
        };

        return client;
    }
}

module.exports = RedisClientFactory;
