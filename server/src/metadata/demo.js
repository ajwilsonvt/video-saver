'use strict';

/*
 * Offline metadata: a readable placeholder title derived from the link itself.
 * Deterministic, so the same link always produces the same result.
 */
const LABELS = { youtube: 'YouTube video', vimeo: 'Vimeo video' };

function createDemoMetadata() {
    return {
        resolve(link) {
            const title = link.provider === 'link'
                ? link.host
                : LABELS[link.provider] + ' ' + link.providerId;
            return Promise.resolve({ title: title, authorName: null, thumbnailUrl: null, source: 'demo' });
        }
    };
}

module.exports = { createDemoMetadata };
