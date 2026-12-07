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
        progress: video.progress || 0,
        version: video.version,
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

function conflict(video) {
    return new ApiError(409, 'version_conflict', 'This video changed since you last read it.', { current: present(video) });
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

    async function ensureUnique(link, ownId) {
        const existing = await store.findByCanonicalUrl(link.canonicalUrl);
        if (existing && existing.id !== ownId) {
            throw duplicate(existing);
        }
    }

    async function current(id) {
        const video = await store.get(id);
        if (!video) {
            throw notFound();
        }
        return video;
    }

    async function requireVersion(id, expected) {
        const video = await current(id);
        if (video.version !== expected) {
            throw conflict(video);
        }
        return video;
    }

    function userFields(input) {
        return {
            notes: input.notes,
            source: input.source,
            tags: input.tags,
            status: input.status,
            progress: input.progress
        };
    }

    return {
        async list(query) {
            const filter = {};
            if (query.tag) {
                filter.tag = String(query.tag).toLowerCase();
            }
            if (query.status) {
                if (STATUSES.indexOf(query.status) === -1) {
                    throw ValidationError.single('status', 'invalid_status', 'Unknown status filter.');
                }
                filter.status = query.status;
            }
            if (query.q) {
                filter.q = String(query.q).slice(0, 100);
            }
            return (await store.list(filter)).map(present);
        },

        async get(id) {
            return present(await current(id));
        },

        /** Previews what saving a link would store, without saving it. */
        async resolve(url) {
            const link = canonicalize(url);
            const [meta, existing] = await Promise.all([
                metadata.resolve(link), store.findByCanonicalUrl(link.canonicalUrl)
            ]);
            return {
                url: link.canonicalUrl,
                provider: link.provider,
                host: link.host,
                embedUrl: embedUrlFor(link.provider, link.providerId, link.startSeconds),
                title: meta.title,
                thumbnailUrl: meta.thumbnailUrl,
                metadataSource: meta.source,
                duplicateOf: existing ? existing.id : null
            };
        },

        async create(body) {
            const input = parseVideoInput(body);
            await ensureUnique(input.link);
            const meta = await metadata.resolve(input.link);
            return present(await store.create(Object.assign(linkFields(input.link), userFields(input), {
                title: input.title || meta.title || input.link.host,
                thumbnailUrl: meta.thumbnailUrl,
                metadataSource: meta.source
            })));
        },

        async update(id, body, expected) {
            const input = parseVideoInput(body);
            const existing = await requireVersion(id, expected);
            await ensureUnique(input.link, id);
            const fields = Object.assign(linkFields(input.link), userFields(input), {
                title: input.title || existing.title
            });
            if (input.link.canonicalUrl !== existing.canonicalUrl) {
                const meta = await metadata.resolve(input.link);
                Object.assign(fields, { thumbnailUrl: meta.thumbnailUrl, metadataSource: meta.source });
            }
            const updated = await store.update(id, fields, expected);
            if (!updated) {
                throw conflict(await current(id));
            }
            return present(updated);
        },

        async remove(id, expected) {
            await requireVersion(id, expected);
            if (!await store.remove(id, expected)) {
                throw conflict(await current(id));
            }
        },

        tags() {
            return store.tags();
        }
    };
}

module.exports = { createVideoService };
