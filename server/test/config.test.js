'use strict';

const assert = require('assert');
const { describe, it } = require('node:test');
const { loadConfig, ConfigError } = require('../src/config');

describe('loadConfig', () => {
    it('defaults to the offline demo', () => {
        assert.deepStrictEqual(loadConfig({}), { port: 3000, store: 'memory', metadata: 'demo', mongodbUri: null });
    });

    it('requires a MongoDB URI for the mongo store', () => {
        assert.throws(() => loadConfig({ VIDEO_SAVER_STORE: 'mongo' }), (error) =>
            error instanceof ConfigError && /MONGODB_URI/.test(error.message));
        assert.strictEqual(loadConfig({ VIDEO_SAVER_STORE: 'mongo', MONGODB_URI: 'mongodb://db/videos' }).mongodbUri,
            'mongodb://db/videos');
    });

    it('names the variable for invalid values', () => {
        [['VIDEO_SAVER_STORE', 'sqlite'], ['VIDEO_SAVER_METADATA', 'scrape'], ['PORT', '99999'], ['PORT', 'abc']]
            .forEach((pair) => {
                const env = {};
                env[pair[0]] = pair[1];
                assert.throws(() => loadConfig(env), (error) => error.message.indexOf(pair[0]) === 0);
            });
    });
});
