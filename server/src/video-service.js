'use strict';

/*
 * Video library use cases. Receives the store and metadata resolver from the
 * composition root and knows nothing about which implementations they are.
 */
const { ApiError, ValidationError } = require('./errors');
const { parseVideoInput, STATUSES } = require('./domain/video-input');
const { canonicalize } = require('./domain/canonicalize');
const { embedUrlFor, PROVIDERS } = require('./domain/providers');

/** The public JSON shape; embedUrl is derived, never stored. */
function present(video) {
    return {
        id: video.id,
        title: video.title,
        url: video.canonicalUrl,
        provider: video.provider,
        providerLabel: PROVIDERS[video.provider] ? PROVIDERS[video.provider].label : 'Link',
        host: video.host,
        embedUrl: embedUrlFor(video.provider, video.providerId, video.startSeconds),
        startSeconds: video.startSeconds,
        notes: video.notes,
        tags: video.tags,
        source: video.source,
        status: video.status,
        thumbnailUrl: video.thumbnailUrl,
        createdAt: video.createdAt,
        updatedAt: video.updatedAt
    };
}

function notFound() {
    return new ApiError(404, 'not_found', 'No saved video has that id.');
}

function duplicate(existing) {
    return new ApiError(409, 'duplicate_link', 'This video is already in your library.', { existingId: existing.id });
}

function createVideoService(store, metadata) {
    function linkFields(link) {
        return {
            canonicalUrl: link.canonicalUrl,
            provider: link.provider,
            providerId: link.providerId,
            startSeconds: link.startSeconds,
            host: link.host
        };
    }

    function ensureUnique(link, ownId) {
        return store.findByCanonicalUrl(link.canonicalUrl).then((existing) => {
            if (existing && existing.id !== ownId) {
                throw duplicate(existing);
            }
        });
    }

    return {
        list(query) {
            const filter = {};
            if (query.tag) {
                filter.tag = String(query.tag).toLowerCase();
            }
            if (query.status) {
                if (STATUSES.indexOf(query.status) === -1) {
                    return Promise.reject(ValidationError.single('status', 'invalid_status', 'Unknown status filter.'));
                }
                filter.status = query.status;
            }
            if (query.q) {
                filter.q = String(query.q).slice(0, 100);
            }
            return store.list(filter).then((videos) => videos.map(present));
        },

        get(id) {
            return store.get(id).then((video) => {
                if (!video) {
                    throw notFound();
                }
                return present(video);
            });
        },

        /** Previews what saving a link would store, without saving it. */
        resolve(url) {
            const link = canonicalize(url);
            return Promise.all([metadata.resolve(link), store.findByCanonicalUrl(link.canonicalUrl)])
                .then((results) => ({
                    url: link.canonicalUrl,
                    provider: link.provider,
                    host: link.host,
                    embedUrl: embedUrlFor(link.provider, link.providerId, link.startSeconds),
                    title: results[0].title,
                    thumbnailUrl: results[0].thumbnailUrl,
                    metadataSource: results[0].source,
                    duplicateOf: results[1] ? results[1].id : null
                }));
        },

        create(body) {
            const input = parseVideoInput(body);
            return ensureUnique(input.link)
                .then(() => metadata.resolve(input.link))
                .then((meta) => store.create(Object.assign(linkFields(input.link), {
                    title: input.title || meta.title || input.link.host,
                    notes: input.notes,
                    source: input.source,
                    tags: input.tags,
                    status: input.status,
                    thumbnailUrl: meta.thumbnailUrl,
                    metadataSource: meta.source
                })))
                .then(present);
        },

        update(id, body) {
            const input = parseVideoInput(body);
            return store.get(id).then((existing) => {
                if (!existing) {
                    throw notFound();
                }
                return ensureUnique(input.link, id).then(() => store.update(id, Object.assign(linkFields(input.link), {
                    title: input.title || existing.title,
                    notes: input.notes,
                    source: input.source,
                    tags: input.tags,
                    status: input.status
                })));
            }).then(present);
        },

        remove(id) {
            return store.remove(id).then((removed) => {
                if (!removed) {
                    throw notFound();
                }
            });
        },

        tags() {
            return store.tags();
        }
    };
}

module.exports = { createVideoService };
