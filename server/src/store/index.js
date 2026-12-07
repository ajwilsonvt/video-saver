'use strict';

/*
 * VideoStore port. Every implementation returns Promises of plain objects:
 *   list({ tag, status, q }) -> [video]  newest first
 *   get(id) -> video | null
 *   findByCanonicalUrl(url) -> video | null
 *   create(fields) -> video at version 1
 *   update(id, fields, version) -> video at version + 1, or null if stale or gone
 *   remove(id, version) -> boolean, false if stale or gone
 *   getReceipt(key) -> receipt | null
 *   putReceipt(key, receipt) -> void
 *   tags() -> [{ tag, count }]
 *   close() -> void
 * This registry is the only place that chooses an implementation.
 */
function createStore(config) {
    if (config.store === 'mongo') {
        return require('./mongo').createMongoStore(config.mongodbUri);
    }
    return require('./memory').createMemoryStore();
}

module.exports = { createStore };
