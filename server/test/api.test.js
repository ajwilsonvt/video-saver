'use strict';

/* Drives the real Express app (router, body parsing, error handling) over HTTP. */
const assert = require('assert');
const request = require('supertest');
const { createApp } = require('../src/app');
const { createMemoryStore } = require('../src/store/memory');
const { createDemoMetadata } = require('../src/metadata/demo');
const { createVideoService } = require('../src/video-service');
const { seed, SAMPLES } = require('../src/seed');

describe('HTTP API', () => {
    let app;

    beforeEach(() => {
        const service = createVideoService(createMemoryStore(), createDemoMetadata());
        app = createApp(service, { log: () => {} });
        return seed(service);
    });

    it('lists the seeded sample library', () => request(app).get('/api/videos').expect(200).then((res) => {
        assert.strictEqual(res.body.length, SAMPLES.length);
        assert.ok(res.body.every((video) => video.url && video.status));
    }));

    it('creates with 201 and a Location header', () => request(app)
        .post('/api/videos').send({ url: 'https://vimeo.com/76979871', tags: ['Short Film'] })
        .expect(201)
        .then((res) => {
            assert.strictEqual(res.headers.location, '/api/videos/' + res.body.id);
            assert.deepStrictEqual(res.body.tags, ['short-film']);
            assert.strictEqual(res.body.embedUrl, 'https://player.vimeo.com/video/76979871');
        }));

    it('rejects unsafe URLs with field details', () => request(app)
        .post('/api/videos').send({ url: 'http://169.254.169.254/latest' })
        .expect(400)
        .then((res) => {
            assert.strictEqual(res.body.error, 'validation_failed');
            assert.strictEqual(res.body.fields[0].code, 'ip_address_not_allowed');
        }));

    it('returns 409 with the existing id for duplicates', () => request(app)
        .post('/api/videos').send({ url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' })
        .expect(409)
        .then((res) => {
            assert.strictEqual(res.body.error, 'duplicate_link');
            assert.ok(res.body.existingId);
        }));

    it('previews a link without saving it', () => request(app)
        .post('/api/resolve').send({ url: 'youtu.be/aqz-KE-bpKQ' })
        .expect(200)
        .then((res) => {
            assert.strictEqual(res.body.provider, 'youtube');
            assert.ok(res.body.duplicateOf);
            return request(app).get('/api/videos').expect(200);
        })
        .then((res) => assert.strictEqual(res.body.length, SAMPLES.length)));

    it('filters with query parameters', () => request(app).get('/api/videos?tag=open-movie&status=unwatched').expect(200)
        .then((res) => assert.deepStrictEqual(res.body.map((v) => v.title).sort(), ['Spring', 'Tears of Steel'])));

    it('uses one error format for malformed input', () => Promise.all([
        request(app).post('/api/videos').set('Content-Type', 'application/json').send('{"url":').expect(400),
        request(app).post('/api/videos').set('Content-Type', 'text/plain').send('hello').expect(415),
        request(app).get('/api/videos/nope').expect(404),
        request(app).get('/api/nothing-here').expect(404),
        request(app).get('/api/videos?status=binged').expect(400),
        request(app).post('/api/videos').send({ url: 'https://vimeo.com/1', notes: 'x'.repeat(20000) }).expect(413)
    ]).then((responses) => {
        assert.deepStrictEqual(responses.map((res) => res.body.error),
            ['malformed_json', 'unsupported_media_type', 'not_found', 'not_found', 'validation_failed', 'too_large']);
    }));

    it('serves the client with security headers', () => request(app).get('/').expect(200)
        .expect('Content-Type', /html/)
        .then((res) => {
            assert.ok(/frame-src https:\/\/www\.youtube-nocookie\.com/.test(res.headers['content-security-policy']));
            assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
            assert.strictEqual(res.headers['x-powered-by'], undefined);
        }));
});
