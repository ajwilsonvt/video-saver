'use strict';

/** Chooses the metadata resolver; the only place that knows both exist. */
function createMetadata(config) {
    if (config.metadata === 'oembed') {
        return require('./oembed').createOembedMetadata();
    }
    return require('./demo').createDemoMetadata();
}

module.exports = { createMetadata };
