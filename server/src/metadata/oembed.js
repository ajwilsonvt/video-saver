'use strict';

/*
 * Fetches titles and thumbnails from provider oEmbed endpoints.
 *
 * Safety rules: only the two fixed endpoints below are ever contacted, never a
 * host taken from user input; redirects are not followed; responses are
 * size-capped, time-limited and schema-checked; thumbnails must come from the
 * provider's image CDN. Any failure resolves to "unavailable" instead of
 * rejecting, so saving a link never depends on a third party being up.
 */
const https = require('https');

const ENDPOINTS = {
    youtube: 'https://www.youtube.com/oembed?format=json&url=',
    vimeo: 'https://vimeo.com/api/oembed.json?url='
};
const THUMBNAIL_HOSTS = { youtube: 'i.ytimg.com', vimeo: 'i.vimeocdn.com' };
const TIMEOUT_MS = 3000;
const MAX_BYTES = 64 * 1024;
const UNAVAILABLE = Object.freeze({ title: null, authorName: null, thumbnailUrl: null, source: 'unavailable' });

function httpGetJson(url) {
    return new Promise((resolve, reject) => {
        const request = https.get(url, (response) => {
            if (response.statusCode !== 200) {
                response.resume();
                return reject(new Error('status ' + response.statusCode));
            }
            let size = 0;
            const chunks = [];
            response.on('data', (chunk) => {
                size += chunk.length;
                if (size > MAX_BYTES) {
                    request.abort();
                    return reject(new Error('response too large'));
                }
                chunks.push(chunk);
            });
            response.on('end', () => {
                try {
                    resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
                } catch (error) {
                    reject(error);
                }
            });
        });
        request.setTimeout(TIMEOUT_MS, () => request.abort());
        request.on('error', reject);
    });
}

function text(value, max) {
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function thumbnail(value, provider) {
    if (typeof value !== 'string') {
        return null;
    }
    const match = /^https:\/\/([^/?#]+)\//.exec(value);
    return match && match[1] === THUMBNAIL_HOSTS[provider] ? value : null;
}

function createOembedMetadata(getJson) {
    const get = getJson || httpGetJson;
    return {
        resolve(link) {
            const endpoint = ENDPOINTS[link.provider];
            if (!endpoint) {
                return Promise.resolve(UNAVAILABLE);
            }
            return get(endpoint + encodeURIComponent(link.canonicalUrl)).then((body) => {
                const title = text(body && body.title, 200);
                if (!title) {
                    return UNAVAILABLE;
                }
                return {
                    title: title,
                    authorName: text(body.author_name, 100),
                    thumbnailUrl: thumbnail(body.thumbnail_url, link.provider),
                    source: link.provider
                };
            }, () => UNAVAILABLE);
        }
    };
}

module.exports = { createOembedMetadata, ENDPOINTS };
