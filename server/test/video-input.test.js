'use strict';

const assert = require('assert');
const { describe, it } = require('node:test');
const { parseVideoInput } = require('../src/domain/video-input');

function fieldsOf(body) {
    try {
        parseVideoInput(body);
    } catch (error) {
        return error.details.fields.map((field) => field.field + ':' + field.code);
    }
    return [];
}

describe('parseVideoInput', () => {
    it('normalizes text, tags and defaults', () => {
        const input = parseVideoInput({
            url: 'youtu.be/aqz-KE-bpKQ',
            title: '  Big Buck Bunny ',
            tags: ['Animation', 'open movie', 'animation', ' '],
            notes: '  '
        });
        assert.strictEqual(input.title, 'Big Buck Bunny');
        assert.deepStrictEqual(input.tags, ['animation', 'open-movie']);
        assert.strictEqual(input.notes, '');
        assert.strictEqual(input.status, 'unwatched');
        assert.strictEqual(input.link.provider, 'youtube');
    });

    it('reports every problem at once', () => {
        assert.deepStrictEqual(fieldsOf({
            url: 'javascript:alert(1)',
            title: 'x'.repeat(201),
            tags: ['ok', '<b>'],
            status: 'binged',
            owner: 'admin'
        }), ['owner:unknown_field', 'url:unsupported_scheme', 'status:invalid_status', 'title:too_long', 'tags:invalid_tag']);
    });

    it('rejects wrong types and non-object bodies', () => {
        assert.deepStrictEqual(fieldsOf({ url: 'https://vimeo.com/1', title: 42, tags: 'a,b' }),
            ['title:invalid_type', 'tags:invalid_type']);
        assert.deepStrictEqual(fieldsOf([]), ['body:invalid_type']);
        assert.deepStrictEqual(fieldsOf({ url: { $gt: '' } }), ['url:invalid_url']);
    });

    it('limits the number of tags', () => {
        const tags = [];
        for (let i = 0; i < 11; i++) {
            tags.push('tag' + i);
        }
        assert.deepStrictEqual(fieldsOf({ url: 'https://vimeo.com/1', tags: tags }), ['tags:too_many']);
    });
});
