'use strict';

/*
 * Turns whatever a user pastes into one canonical, safe reference.
 *
 * Equivalent links collapse to the same canonical URL (so the library can
 * refuse duplicates), supported providers get an embed URL built from a
 * validated id, and anything that could point into a private network is
 * rejected outright. Nothing here performs network I/O.
 */
const URL = require('url').URL;
const { ValidationError } = require('../errors');
const { PROVIDERS } = require('./providers');

const MAX_URL_LENGTH = 2048;
const TRACKING_PARAM = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|si|feature)$/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const PRIVATE_SUFFIXES = ['.local', '.localhost', '.internal', '.lan', '.home', '.corp', '.intranet'];

function reject(code, message) {
    throw ValidationError.single('url', code, message);
}

function parse(raw) {
    const text = String(raw === undefined || raw === null ? '' : raw).trim();
    if (!text) {
        reject('required', 'Paste a link to a video.');
    }
    if (text.length > MAX_URL_LENGTH) {
        reject('too_long', 'Links are limited to ' + MAX_URL_LENGTH + ' characters.');
    }
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text;
    try {
        return new URL(withScheme);
    } catch (error) {
        return reject('invalid_url', 'That does not look like a web address.');
    }
}

function checkHost(url) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        reject('unsupported_scheme', 'Only http and https links can be saved.');
    }
    if (url.username || url.password) {
        reject('credentials_in_url', 'Links containing a username or password are not accepted.');
    }
    if (url.port) {
        reject('port_not_allowed', 'Links with an explicit port are not accepted.');
    }
    const host = url.hostname.replace(/\.$/, '');
    if (IPV4.test(host) || host.charAt(0) === '[' || host.indexOf(':') !== -1) {
        reject('ip_address_not_allowed', 'Use the site name instead of an IP address.');
    }
    if (host.indexOf('.') === -1 || PRIVATE_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
        reject('private_host', 'Links to local or private network hosts are not accepted.');
    }
    return host;
}

function plainLink(url, host) {
    url.hash = '';
    const kept = [];
    url.searchParams.forEach((value, key) => {
        if (!TRACKING_PARAM.test(key)) {
            kept.push([key, value]);
        }
    });
    url.search = '';
    kept.forEach((pair) => url.searchParams.append(pair[0], pair[1]));
    url.hostname = host;
    return {
        provider: 'link',
        providerId: null,
        startSeconds: null,
        host: host,
        canonicalUrl: url.toString()
    };
}

/**
 * Returns { provider, providerId, startSeconds, host, canonicalUrl } or throws
 * a ValidationError with a specific code.
 */
function canonicalize(raw) {
    const url = parse(raw);
    const host = checkHost(url);
    const names = Object.keys(PROVIDERS);
    for (let i = 0; i < names.length; i++) {
        const provider = PROVIDERS[names[i]];
        if (!provider.matches(host)) {
            continue;
        }
        const id = provider.id(url);
        if (!id || !provider.validId(id)) {
            reject('invalid_video_id', 'That ' + provider.label + ' link does not point to a single video.');
        }
        const start = provider.start(url);
        return {
            provider: names[i],
            providerId: id,
            startSeconds: start,
            host: host,
            canonicalUrl: provider.canonicalUrl(id, start)
        };
    }
    return plainLink(url, host);
}

module.exports = { canonicalize, MAX_URL_LENGTH };
