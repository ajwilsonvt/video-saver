'use strict';

/* Loads an optional .env from the repository root before configuration is read. */
const path = require('path');

try {
    process.loadEnvFile(path.join(__dirname, '..', '..', '.env'));
} catch (error) {
    if (error.code !== 'ENOENT') {
        throw error;
    }
}
