'use strict';

/*
 * VideoStore port. Every implementation returns Promises of plain objects:
 *   list({ tag, status, q }) -> [video]  newest first
 *   get(id) -> video | null
 *   findByCanonicalUrl(url) -> video | null
 *   create(fields) -> video
 *   update(id, fields) -> video | null
 *   remove(id) -> boolean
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
