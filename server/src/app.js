'use strict';

/*
 * Builds the Express application: security headers, a size-limited JSON API
 * under /api, the static AngularJS client, and one JSON error format.
 */
const path = require('path');
const express = require('express');
const bodyParser = require('body-parser');
const { ApiError } = require('./errors');
const { videoRoutes } = require('./routes/videos');

const CLIENT_DIR = path.join(__dirname, '..', '..', 'client');

const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self' https://ajax.googleapis.com",
    "style-src 'self' https://maxcdn.bootstrapcdn.com 'unsafe-inline'",
    "font-src https://maxcdn.bootstrapcdn.com",
    "img-src 'self' data: https://i.ytimg.com https://i.vimeocdn.com",
    'frame-src https://www.youtube-nocookie.com https://player.vimeo.com',
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'"
].join('; ');

function securityHeaders(req, res, next) {
    res.set({
        'Content-Security-Policy': CONTENT_SECURITY_POLICY,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    next();
}

function requireJson(req, res, next) {
    if ((req.method === 'POST' || req.method === 'PUT') && !req.is('application/json')) {
        return next(new ApiError(415, 'unsupported_media_type', 'Send JSON with Content-Type: application/json.'));
    }
    next();
}

function errorHandler(log) {
    // Express recognizes error middleware by its four parameters.
    return (error, req, res, next) => { // eslint-disable-line no-unused-vars
        if (error.type === 'entity.parse.failed') {
            error = new ApiError(400, 'malformed_json', 'The request body is not valid JSON.');
        } else if (error.type === 'entity.too.large') {
            error = new ApiError(413, 'too_large', 'The request body is too large.');
        }
        if (!(error instanceof ApiError)) {
            log(error);
            error = new ApiError(500, 'internal_error', 'Something went wrong. Please try again.');
        }
        res.status(error.status).json(Object.assign({ error: error.code, message: error.message }, error.details));
    };
}

function createApp(service, options) {
    const log = (options && options.log) || ((error) => console.error(error)); // eslint-disable-line no-console
    const app = express();
    app.disable('x-powered-by');
    app.use(securityHeaders);
    app.use('/api', requireJson, bodyParser.json({ limit: '10kb', strict: true }), videoRoutes(service));
    app.use('/api', (req, res, next) => next(new ApiError(404, 'not_found', 'No such API endpoint.')));
    app.use(express.static(CLIENT_DIR, { index: 'index.html' }));
    app.use(errorHandler(log));
    return app;
}

module.exports = { createApp };
