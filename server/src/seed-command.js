'use strict';

/* npm run seed: adds the sample library to the configured store (for MongoDB). */
require('dotenv').config();
const { loadConfig } = require('./config');
const { createStore } = require('./store');
const { createMetadata } = require('./metadata');
const { createVideoService } = require('./video-service');
const { seed } = require('./seed');

const config = loadConfig();
const store = createStore(config);
seed(createVideoService(store, createMetadata(config)))
    .then((added) => console.log('Added ' + added + ' sample videos.')) // eslint-disable-line no-console
    .catch((error) => {
        console.error(error.message); // eslint-disable-line no-console
        process.exitCode = 1;
    })
    .then(() => store.close());
