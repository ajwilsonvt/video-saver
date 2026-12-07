'use strict';

/*
 * Behavior every VideoStore must share, run through the service so it covers
 * duplicate detection too. The MongoDB run needs a disposable database and is
 * skipped unless TEST_MONGODB_URI is set.
 */
const assert = require('assert');
const { describe, it, beforeEach, afterEach } = require('node:test');
const { createMemoryStore } = require('../src/store/memory');
const { createDemoMetadata } = require('../src/metadata/demo');
const { createVideoService } = require('../src/video-service');

const stores = [['memory', () => createMemoryStore()]];
if (process.env.TEST_MONGODB_URI) {
    stores.push(['mongo', () => require('../src/store/mongo').createMongoStore(process.env.TEST_MONGODB_URI)]);
}

stores.forEach((entry) => {
    describe('video library on the ' + entry[0] + ' store', () => {
        let store;
        let service;

        beforeEach(() => {
            store = entry[1]();
            service = createVideoService(store, createDemoMetadata());
        });

        afterEach(() => store.list().then((videos) =>
            Promise.all(videos.map((video) => store.remove(video.id, video.version)))).then(() => store.close()));

        it('creates, reads, updates and deletes', () => service
            .create({ url: 'https://youtu.be/aqz-KE-bpKQ', tags: ['animation'] })
            .then((video) => {
                assert.strictEqual(video.title, 'YouTube video aqz-KE-bpKQ');
                assert.strictEqual(video.embedUrl, 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ');
                assert.ok(/^[0-9a-f]{24}$/.test(video.id));
                return service.update(video.id, { url: video.url, title: 'Big Buck Bunny', status: 'watched' }, 1);
            })
            .then((video) => {
                assert.strictEqual(video.title, 'Big Buck Bunny');
                assert.deepStrictEqual(video.tags, []);
                assert.strictEqual(video.version, 2);
                return service.remove(video.id, 2).then(() => service.get(video.id));
            })
            .then(() => assert.fail('expected not found'), (error) => assert.strictEqual(error.code, 'not_found')));

        it('refuses a second copy of an equivalent link', () => service
            .create({ url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' })
            .then((first) => service.create({ url: 'youtu.be/aqz-KE-bpKQ?si=x' }).then(
                () => assert.fail('expected duplicate'),
                (error) => {
                    assert.strictEqual(error.code, 'duplicate_link');
                    assert.strictEqual(error.details.existingId, first.id);
                })));

        it('filters by tag, status and text, newest first', () => service
            .create({ url: 'https://vimeo.com/1', title: 'Alpha', tags: ['a'], status: 'watched' })
            .then(() => service.create({ url: 'https://vimeo.com/2', title: 'Beta', tags: ['a', 'b'] }))
            .then(() => Promise.all([
                service.list({ tag: 'a' }), service.list({ status: 'watched' }), service.list({ q: 'BET' }), service.tags()
            ]))
            .then((results) => {
                assert.deepStrictEqual(results[0].map((v) => v.title), ['Beta', 'Alpha']);
                assert.deepStrictEqual(results[1].map((v) => v.title), ['Alpha']);
                assert.deepStrictEqual(results[2].map((v) => v.title), ['Beta']);
                assert.deepStrictEqual(results[3], [{ tag: 'a', count: 2 }, { tag: 'b', count: 1 }]);
            }));

        it('rejects stale writes and returns the current copy', async () => {
            const video = await service.create({ url: 'https://vimeo.com/5', title: 'One' });
            await service.update(video.id, { url: video.url, title: 'Two' }, 1);
            for (const stale of [service.update(video.id, { url: video.url, title: 'Three' }, 1), service.remove(video.id, 1)]) {
                await assert.rejects(stale, (error) =>
                    error.code === 'version_conflict' && error.details.current.title === 'Two');
            }
        });

        it('treats unknown and malformed ids as not found', () => Promise.all([
            service.get('ffffffffffffffffffffffff').catch((error) => error.code),
            service.get('not-an-id').catch((error) => error.code),
            service.remove('not-an-id', 1).catch((error) => error.code)
        ]).then((codes) => assert.deepStrictEqual(codes, ['not_found', 'not_found', 'not_found'])));
    });
});
