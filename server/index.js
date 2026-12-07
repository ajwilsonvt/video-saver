'use strict';

/*
 * Composition root: reads configuration, picks the store and metadata
 * implementations, seeds demo mode, and starts the HTTP server.
 */
require('dotenv').config();
const { loadConfig, ConfigError } = require('./src/config');
const { createStore } = require('./src/store');
const { createMetadata } = require('./src/metadata');
const { createVideoService } = require('./src/video-service');
const { createApp } = require('./src/app');
const { seed } = require('./src/seed');

/* eslint-disable no-console */
let config;
try {
    config = loadConfig();
} catch (error) {
    if (error instanceof ConfigError) {
        console.error('Configuration error: ' + error.message);
        process.exit(1);
    }
    throw error;
}

const service = createVideoService(createStore(config), createMetadata(config));
const ready = config.store === 'memory' ? seed(service) : Promise.resolve(0);

ready.then(() => {
    createApp(service).listen(config.port, '127.0.0.1', () => {
        console.log('Video Saver (' + config.store + ' store, ' + config.metadata + ' metadata) at http://localhost:' + config.port + '/');
    });
}).catch((error) => {
    console.error('Startup failed: ' + error.message);
    process.exit(1);
});
