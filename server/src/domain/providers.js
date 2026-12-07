'use strict';

/*
 * Recognizes links to supported video providers and builds their canonical
 * watch URL and embed URL. Embed URLs are only ever constructed here, from a
 * validated provider id, never copied from user input.
 */

const YOUTUBE_HOSTS = new Set([
    'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
    'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be'
]);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^[0-9]{1,12}$/;
const MAX_START_SECONDS = 24 * 60 * 60;

function segments(url) {
    return url.pathname.split('/').filter(Boolean);
}

/** Parses "90", "90s", "1m30s" or "1h2m3s" into seconds; null if absent or invalid. */
function parseStart(value) {
    if (!value) {
        return null;
    }
    let seconds;
    if (/^\d+$/.test(value)) {
        seconds = Number(value);
    } else {
        const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
        if (!match || !match[0]) {
            return null;
        }
        seconds = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
    }
    return seconds > 0 && seconds <= MAX_START_SECONDS ? seconds : null;
}

function youtubeId(url) {
    const parts = segments(url);
    if (url.hostname === 'youtu.be') {
        return parts[0];
    }
    if (parts[0] === 'watch') {
        return url.searchParams.get('v');
    }
    if (['embed', 'v', 'shorts', 'live'].indexOf(parts[0]) !== -1) {
        return parts[1];
    }
    return null;
}

function vimeoId(url) {
    const parts = segments(url);
    if (url.hostname === 'player.vimeo.com') {
        return parts[0] === 'video' ? parts[1] : null;
    }
    // vimeo.com/ID, vimeo.com/channels/NAME/ID, vimeo.com/groups/NAME/videos/ID
    const last = parts[parts.length - 1];
    return parts.length === 1 || parts[0] === 'channels' || parts[0] === 'groups' ? last : null;
}

const PROVIDERS = {
    youtube: {
        label: 'YouTube',
        matches: (host) => YOUTUBE_HOSTS.has(host),
        id: youtubeId,
        validId: (id) => YOUTUBE_ID.test(id),
        start: (url) => parseStart(url.searchParams.get('t') || url.searchParams.get('start')),
        canonicalUrl: (id, start) => 'https://www.youtube.com/watch?v=' + id + (start ? '&t=' + start + 's' : ''),
        embedUrl: (id, start) => 'https://www.youtube-nocookie.com/embed/' + id + (start ? '?start=' + start : '')
    },
    vimeo: {
        label: 'Vimeo',
        matches: (host) => VIMEO_HOSTS.has(host),
        id: vimeoId,
        validId: (id) => VIMEO_ID.test(id),
        start: (url) => {
            const hash = /^#t=(\w+)$/.exec(url.hash);
            return hash ? parseStart(hash[1]) : null;
        },
        canonicalUrl: (id, start) => 'https://vimeo.com/' + id + (start ? '#t=' + start + 's' : ''),
        embedUrl: (id, start) => 'https://player.vimeo.com/video/' + id + (start ? '#t=' + start + 's' : '')
    }
};

/** Builds the embed URL for a stored video, or null for plain links. */
function embedUrlFor(provider, providerId, startSeconds) {
    const definition = PROVIDERS[provider];
    return definition ? definition.embedUrl(providerId, startSeconds) : null;
}

module.exports = { PROVIDERS, embedUrlFor, parseStart };
