'use strict';

const assert = require('assert');
const { describe, it } = require('node:test');
const { canonicalize } = require('../src/domain/canonicalize');

function codeOf(input) {
    try {
        canonicalize(input);
    } catch (error) {
        return error.details.fields[0].code;
    }
    return 'accepted';
}

describe('canonicalize', () => {
    const youtube = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
    const equivalentYoutube = [
        'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        'http://youtube.com/watch?v=aqz-KE-bpKQ&feature=share&list=PL123',
        'https://m.youtube.com/watch?app=desktop&v=aqz-KE-bpKQ',
        'https://youtu.be/aqz-KE-bpKQ',
        'youtu.be/aqz-KE-bpKQ?si=tracking',
        'https://www.youtube.com/embed/aqz-KE-bpKQ',
        'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ',
        'https://www.youtube.com/shorts/aqz-KE-bpKQ',
        '  https://WWW.YOUTUBE.COM/watch?v=aqz-KE-bpKQ#comments  '
    ];

    equivalentYoutube.forEach((input) => {
        it('collapses ' + input.trim() + ' to the canonical watch URL', () => {
            const link = canonicalize(input);
            assert.strictEqual(link.provider, 'youtube');
            assert.strictEqual(link.providerId, 'aqz-KE-bpKQ');
            assert.strictEqual(link.canonicalUrl, youtube);
        });
    });

    it('keeps a start time in every accepted format', () => {
        ['t=90', 't=90s', 't=1m30s', 'start=90'].forEach((param) => {
            const link = canonicalize('https://www.youtube.com/watch?v=aqz-KE-bpKQ&' + param);
            assert.strictEqual(link.startSeconds, 90);
            assert.strictEqual(link.canonicalUrl, youtube + '&t=90s');
        });
        assert.strictEqual(canonicalize('https://youtu.be/aqz-KE-bpKQ?t=1h0m1s').startSeconds, 3601);
        assert.strictEqual(canonicalize('https://youtu.be/aqz-KE-bpKQ?t=banana').startSeconds, null);
    });

    it('recognizes Vimeo pages and players', () => {
        ['https://vimeo.com/1084537', 'https://player.vimeo.com/video/1084537',
            'https://vimeo.com/channels/staffpicks/1084537'].forEach((input) => {
            const link = canonicalize(input);
            assert.strictEqual(link.provider, 'vimeo');
            assert.strictEqual(link.canonicalUrl, 'https://vimeo.com/1084537');
        });
    });

    it('stores other sites as plain links without tracking parameters or fragments', () => {
        const link = canonicalize('https://Archive.org/details/x?utm_source=mail&b=2&fbclid=abc#top');
        assert.strictEqual(link.provider, 'link');
        assert.strictEqual(link.canonicalUrl, 'https://archive.org/details/x?b=2');
    });

    it('shows internationalized hostnames as punycode so lookalikes are visible', () => {
        const link = canonicalize('https://y\u043eutube.com/watch?v=aqz-KE-bpKQ');
        assert.strictEqual(link.provider, 'link');
        assert.ok(link.host.indexOf('xn--') === 0, link.host);
    });

    const hostile = [
        ['', 'required'],
        ['javascript:alert(1)', 'unsupported_scheme'],
        ['data:text/html,<script>alert(1)</script>', 'unsupported_scheme'],
        ['file:///etc/passwd', 'unsupported_scheme'],
        ['ftp://example.com/video.mp4', 'unsupported_scheme'],
        ['http://127.0.0.1/admin', 'ip_address_not_allowed'],
        ['http://2130706433/', 'ip_address_not_allowed'],
        ['http://0x7f.1/', 'ip_address_not_allowed'],
        ['http://[::1]/', 'ip_address_not_allowed'],
        ['http://169.254.169.254/latest/meta-data/', 'ip_address_not_allowed'],
        ['http://localhost:3000/', 'port_not_allowed'],
        ['http://localhost/', 'private_host'],
        ['http://router.local/', 'private_host'],
        ['http://intranet/', 'private_host'],
        ['https://user:pass@youtube.com/watch?v=aqz-KE-bpKQ', 'credentials_in_url'],
        ['https://youtube.com@evil.example/', 'credentials_in_url'],
        ['https://www.youtube.com/watch?v=short', 'invalid_video_id'],
        ['https://www.youtube.com/channel/UC123', 'invalid_video_id'],
        ['https://vimeo.com/about', 'invalid_video_id'],
        ['https://' + 'a'.repeat(2050) + '.com', 'too_long'],
        ['http://', 'invalid_url']
    ];

    hostile.forEach((testCase) => {
        it('rejects ' + testCase[0].slice(0, 50) + ' as ' + testCase[1], () => {
            assert.strictEqual(codeOf(testCase[0]), testCase[1]);
        });
    });
});
