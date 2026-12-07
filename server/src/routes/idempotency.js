'use strict';

/*
 * Makes mutations safe to replay. A successful response is remembered under the
 * client's Idempotency-Key; a repeat of the same request receives it again
 * without running twice. Failures are not remembered, so they can be retried.
 */
const crypto = require('crypto');
const { ApiError } = require('../errors');

const KEY = /^[A-Za-z0-9_-]{8,100}$/;

function fingerprint(req) {
    const parts = [req.method, req.originalUrl, req.get('If-Match') || '', req.body || null];
    return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function send(res, reply) {
    res.status(reply.status);
    if (reply.location) {
        res.location(reply.location);
    }
    if (reply.body === undefined) {
        return res.end();
    }
    if (reply.body.version) {
        res.set('ETag', '"' + reply.body.version + '"');
    }
    return res.json(reply.body);
}

function idempotent(receipts) {
    const running = new Map();

    async function runOnce(key, req, handler) {
        const print = fingerprint(req);
        const saved = await receipts.getReceipt(key);
        if (saved) {
            if (saved.fingerprint !== print) {
                throw new ApiError(422, 'key_reused', 'That Idempotency-Key was used for a different request.');
            }
            return saved.reply;
        }
        const reply = await handler(req);
        await receipts.putReceipt(key, { fingerprint: print, reply: JSON.parse(JSON.stringify(reply)) });
        return reply;
    }

    return (handler) => async (req, res) => {
        const key = req.get('Idempotency-Key');
        if (key === undefined) {
            return send(res, await handler(req));
        }
        if (!KEY.test(key)) {
            throw new ApiError(400, 'invalid_key', 'Idempotency-Key must be 8 to 100 letters, digits, - or _.');
        }
        // Concurrent repeats wait for the first attempt instead of racing it.
        while (running.has(key)) {
            await running.get(key).catch(() => {});
        }
        const attempt = runOnce(key, req, handler);
        running.set(key, attempt);
        try {
            return send(res, await attempt);
        } finally {
            running.delete(key);
        }
    };
}

module.exports = { idempotent };
