'use strict';

const assert = require('assert');
const { describe, it } = require('node:test');
const { canonicalize } = require('../src/domain/canonicalize');
const { createDemoMetadata } = require('../src/metadata/demo');
const { createOembedMetadata, ENDPOINTS } = require('../src/metadata/oembed');

describe('metadata', () => {
    const youtube = canonicalize('https://youtu.be/aqz-KE-bpKQ');

    it('demo resolver is offline and deterministic', () => {
        const demo = createDemoMetadata();
        return Promise.all([demo.resolve(youtube), demo.resolve(youtube)]).then((results) => {
            assert.deepStrictEqual(results[0], results[1]);
            assert.strictEqual(results[0].title, 'YouTube video aqz-KE-bpKQ');
        });
    });

    it('oEmbed only contacts the fixed provider endpoint', () => {
        const requested = [];
        const oembed = createOembedMetadata((url) => {
            requested.push(url);
            return Promise.resolve({ title: 'Big Buck Bunny', author_name: 'Blender', thumbnail_url: 'https://i.ytimg.com/vi/x/hq.jpg' });
        });
        return oembed.resolve(youtube).then((meta) => {
            assert.deepStrictEqual(requested, [ENDPOINTS.youtube + encodeURIComponent(youtube.canonicalUrl)]);
            assert.strictEqual(meta.title, 'Big Buck Bunny');
            assert.strictEqual(meta.thumbnailUrl, 'https://i.ytimg.com/vi/x/hq.jpg');
        });
    });

    it('oEmbed never fetches plain links', () => {
        const oembed = createOembedMetadata(() => {
            throw new Error('must not be called');
        });
        return oembed.resolve(canonicalize('https://archive.org/details/x')).then((meta) => {
            assert.strictEqual(meta.source, 'unavailable');
        });
    });

    it('oEmbed drops off-CDN thumbnails and survives failures', () => {
        const hostile = createOembedMetadata(() => Promise.resolve({ title: 'ok', thumbnail_url: 'https://evil.example/x.png' }));
        const failing = createOembedMetadata(() => Promise.reject(new Error('timeout')));
        const empty = createOembedMetadata(() => Promise.resolve({ html: '<iframe>' }));
        return Promise.all([hostile.resolve(youtube), failing.resolve(youtube), empty.resolve(youtube)]).then((results) => {
            assert.strictEqual(results[0].thumbnailUrl, null);
            assert.strictEqual(results[1].source, 'unavailable');
            assert.strictEqual(results[2].source, 'unavailable');
        });
    });
});
