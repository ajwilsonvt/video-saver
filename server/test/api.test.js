'use strict';

/* Drives the real Express app over HTTP on an ephemeral port. */
const assert = require('assert');
const { describe, it, beforeEach, afterEach } = require('node:test');
const { createApp } = require('../src/app');
const { createMemoryStore } = require('../src/store/memory');
const { createDemoMetadata } = require('../src/metadata/demo');
const { createVideoService } = require('../src/video-service');
const { seed, SAMPLES } = require('../src/seed');

describe('HTTP API', () => {
    let server;
    let base;

    beforeEach(async () => {
        const store = createMemoryStore();
        const service = createVideoService(store, createDemoMetadata());
        await seed(service);
        server = createApp(service, store, { log: () => {} }).listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        base = 'http://127.0.0.1:' + server.address().port;
    });

    afterEach(() => new Promise((resolve) => server.close(resolve)));

    async function call(method, path, body, headers) {
        const response = await fetch(base + path, {
            method,
            headers: Object.assign(body === undefined ? {} : { 'Content-Type': 'application/json' }, headers),
            body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body)
        });
        const text = await response.text();
        return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
    }

    const library = async () => (await call('GET', '/api/videos')).body;

    it('creates with 201, Location and ETag', async () => {
        const res = await call('POST', '/api/videos', { url: 'https://vimeo.com/76979871', tags: ['Short Film'] });
        assert.strictEqual(res.status, 201);
        assert.strictEqual(res.headers.get('location'), '/api/videos/' + res.body.id);
        assert.strictEqual(res.headers.get('etag'), '"1"');
        assert.deepStrictEqual(res.body.tags, ['short-film']);
    });

    it('applies a replayed create only once', async () => {
        const send = () => call('POST', '/api/videos', { url: 'https://vimeo.com/42' }, { 'Idempotency-Key': 'create-key-1' });
        const [first, second] = await Promise.all([send(), send()]);
        assert.deepStrictEqual([first.status, second.status], [201, 201]);
        assert.strictEqual(first.body.id, second.body.id);
        assert.strictEqual((await library()).length, SAMPLES.length + 1);
    });

    it('replays updates and deletes instead of reporting a conflict', async () => {
        const [video] = await library();
        const update = () => call('PUT', '/api/videos/' + video.id, { url: video.url, progress: 40 },
            { 'If-Match': '"1"', 'Idempotency-Key': 'update-key-1' });
        assert.strictEqual((await update()).body.version, 2);
        assert.strictEqual((await update()).body.version, 2);
        const remove = () => call('DELETE', '/api/videos/' + video.id, undefined,
            { 'If-Match': '"2"', 'Idempotency-Key': 'delete-key-1' });
        assert.strictEqual((await remove()).status, 204);
        assert.strictEqual((await remove()).status, 204);
    });

    it('refuses a key reused for a different request', async () => {
        const headers = { 'Idempotency-Key': 'shared-key-1' };
        await call('POST', '/api/videos', { url: 'https://vimeo.com/42' }, headers);
        const res = await call('POST', '/api/videos', { url: 'https://vimeo.com/43' }, headers);
        assert.strictEqual(res.body.error, 'key_reused');
    });

    it('answers a stale write with 409 and the server copy', async () => {
        const [video] = await library();
        const path = '/api/videos/' + video.id;
        await call('PUT', path, { url: video.url, title: 'Edited elsewhere' }, { 'If-Match': '"1"' });
        const res = await call('PUT', path, { url: video.url, title: 'Offline edit' }, { 'If-Match': '"1"' });
        assert.strictEqual(res.status, 409);
        assert.strictEqual(res.body.error, 'version_conflict');
        assert.strictEqual(res.body.current.title, 'Edited elsewhere');
        assert.strictEqual((await call('GET', path)).body.title, 'Edited elsewhere');
    });

    it('requires If-Match on writes', async () => {
        const [video] = await library();
        assert.strictEqual((await call('DELETE', '/api/videos/' + video.id)).status, 428);
    });

    it('rejects unsafe URLs with field details', async () => {
        const res = await call('POST', '/api/videos', { url: 'http://169.254.169.254/latest' });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.body.fields[0].code, 'ip_address_not_allowed');
    });

    it('uses one error format for malformed input', async () => {
        const responses = await Promise.all([
            call('POST', '/api/videos', '{"url":'),
            call('POST', '/api/videos', 'hello', { 'Content-Type': 'text/plain' }),
            call('GET', '/api/videos/nope'),
            call('GET', '/api/nothing-here'),
            call('GET', '/api/videos?status=binged'),
            call('POST', '/api/videos', { url: 'https://vimeo.com/1', notes: 'x'.repeat(20000) })
        ]);
        assert.deepStrictEqual(responses.map((res) => res.body.error),
            ['malformed_json', 'unsupported_media_type', 'not_found', 'not_found', 'validation_failed', 'too_large']);
    });

    it('sends security headers', async () => {
        const res = await call('GET', '/api/tags');
        assert.match(res.headers.get('content-security-policy'), /script-src 'self';/);
        assert.strictEqual(res.headers.get('x-powered-by'), null);
    });
});
