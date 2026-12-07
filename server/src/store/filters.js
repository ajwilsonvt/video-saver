'use strict';

/*
 * Filtering rules shared by both stores so they behave identically:
 * a tag must match exactly, status exactly, and the text query must appear
 * (case-insensitively) in the title, notes, source or link.
 */

function matchesFilter(video, filter) {
    if (filter.tag && video.tags.indexOf(filter.tag) === -1) {
        return false;
    }
    if (filter.status && video.status !== filter.status) {
        return false;
    }
    if (filter.q) {
        const needle = filter.q.toLowerCase();
        const haystack = [video.title, video.notes, video.source, video.canonicalUrl].join('\n').toLowerCase();
        return haystack.indexOf(needle) !== -1;
    }
    return true;
}

function sortNewestFirst(videos) {
    return videos.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
}

function tagCounts(videos) {
    const counts = {};
    videos.forEach((video) => video.tags.forEach((tag) => {
        counts[tag] = (counts[tag] || 0) + 1;
    }));
    return Object.keys(counts).sort().map((tag) => ({ tag: tag, count: counts[tag] }));
}

/** Escapes text for use inside a regular expression (used by the Mongo store). */
function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { matchesFilter, sortNewestFirst, tagCounts, escapeRegExp };
