'use strict';

/*
 * In-process VideoStore for demo mode and tests. Ids are 24 hex characters,
 * like MongoDB ObjectIds, so clients and routes treat both stores the same.
 */
const { matchesFilter, tagCounts, sortNewestFirst } = require('./filters');

function createMemoryStore() {
    const videos = new Map();
    const receipts = new Map();
    let counter = 0;

    function copy(video) {
        return video ? Object.assign({}, video, { tags: video.tags.slice() }) : null;
    }

    return {
        list(filter) {
            const found = [];
            videos.forEach((video) => {
                if (matchesFilter(video, filter || {})) {
                    found.push(copy(video));
                }
            });
            return Promise.resolve(sortNewestFirst(found));
        },
        get(id) {
            return Promise.resolve(copy(videos.get(id)));
        },
        findByCanonicalUrl(url) {
            let match = null;
            videos.forEach((video) => {
                if (video.canonicalUrl === url) {
                    match = copy(video);
                }
            });
            return Promise.resolve(match);
        },
        create(fields) {
            counter += 1;
            const now = new Date();
            const video = Object.assign({}, fields, {
                id: ('000000000000000000000000' + counter.toString(16)).slice(-24),
                version: 1,
                createdAt: now,
                updatedAt: now
            });
            videos.set(video.id, video);
            return Promise.resolve(copy(video));
        },
        update(id, fields, version) {
            const existing = videos.get(id);
            if (!existing || existing.version !== version) {
                return Promise.resolve(null);
            }
            const updated = Object.assign({}, existing, fields, { id: id, version: version + 1, updatedAt: new Date() });
            videos.set(id, updated);
            return Promise.resolve(copy(updated));
        },
        remove(id, version) {
            const existing = videos.get(id);
            return Promise.resolve(Boolean(existing && existing.version === version && videos.delete(id)));
        },
        getReceipt(key) {
            return Promise.resolve(receipts.get(key) || null);
        },
        putReceipt(key, receipt) {
            receipts.set(key, receipt);
            if (receipts.size > 1000) {
                receipts.delete(receipts.keys().next().value);
            }
            return Promise.resolve();
        },
        tags() {
            const all = [];
            videos.forEach((video) => all.push(video));
            return Promise.resolve(tagCounts(all));
        },
        close() {
            return Promise.resolve();
        }
    };
}

module.exports = { createMemoryStore };
