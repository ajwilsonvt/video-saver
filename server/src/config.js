'use strict';

/*
 * Reads and validates every setting from the environment, once. No other
 * module reads process.env. Invalid values stop startup with a named error.
 */

const STORES = ['memory', 'mongo'];
const METADATA = ['demo', 'oembed'];

class ConfigError extends Error {}

function oneOf(env, name, allowed, fallback) {
    const value = env[name] || fallback;
    if (allowed.indexOf(value) === -1) {
        throw new ConfigError(name + ' must be one of: ' + allowed.join(', '));
    }
    return value;
}

function port(env, name, fallback) {
    const raw = env[name];
    if (raw === undefined || raw === '') {
        return fallback;
    }
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || value < 1 || value > 65535) {
        throw new ConfigError(name + ' must be a port number between 1 and 65535');
    }
    return value;
}

function loadConfig(env) {
    const source = env || process.env;
    const store = oneOf(source, 'VIDEO_SAVER_STORE', STORES, 'memory');
    const config = {
        port: port(source, 'PORT', 3000),
        store: store,
        metadata: oneOf(source, 'VIDEO_SAVER_METADATA', METADATA, 'demo'),
        mongodbUri: null
    };
    if (store === 'mongo') {
        if (!source.MONGODB_URI) {
            throw new ConfigError('MONGODB_URI is required when VIDEO_SAVER_STORE=mongo');
        }
        if (!/^mongodb(\+srv)?:\/\//.test(source.MONGODB_URI)) {
            throw new ConfigError('MONGODB_URI must start with mongodb://');
        }
        config.mongodbUri = source.MONGODB_URI;
    }
    return Object.freeze(config);
}

module.exports = { loadConfig, ConfigError };
