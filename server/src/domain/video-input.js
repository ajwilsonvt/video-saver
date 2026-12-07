'use strict';

/*
 * Validates and normalizes the JSON body for creating or updating a video.
 * Unknown fields are rejected rather than ignored, so typos surface early.
 */
const { ValidationError } = require('../errors');
const { canonicalize } = require('./canonicalize');

const STATUSES = ['unwatched', 'watching', 'watched'];
const FIELDS = ['url', 'title', 'notes', 'tags', 'source', 'status', 'progress'];
const LIMITS = { title: 200, notes: 2000, source: 100 };
const MAX_TAGS = 10;
const TAG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_TAG_LENGTH = 30;

function optionalText(body, field, errors) {
    const value = body[field];
    if (value === undefined || value === null) {
        return '';
    }
    if (typeof value !== 'string') {
        errors.push({ field: field, code: 'invalid_type', message: field + ' must be text.' });
        return '';
    }
    const trimmed = value.trim();
    if (trimmed.length > LIMITS[field]) {
        errors.push({ field: field, code: 'too_long', message: field + ' is limited to ' + LIMITS[field] + ' characters.' });
    }
    return trimmed;
}

function normalizeTags(value, errors) {
    if (value === undefined || value === null) {
        return [];
    }
    if (!Array.isArray(value)) {
        errors.push({ field: 'tags', code: 'invalid_type', message: 'tags must be a list.' });
        return [];
    }
    const tags = [];
    value.forEach((raw) => {
        if (typeof raw !== 'string') {
            errors.push({ field: 'tags', code: 'invalid_type', message: 'Each tag must be text.' });
            return;
        }
        const tag = raw.trim().toLowerCase().replace(/\s+/g, '-');
        if (!tag) {
            return;
        }
        if (tag.length > MAX_TAG_LENGTH || !TAG.test(tag)) {
            errors.push({ field: 'tags', code: 'invalid_tag', message: '"' + raw + '" is not a valid tag (letters, digits and dashes).' });
        } else if (tags.indexOf(tag) === -1) {
            tags.push(tag);
        }
    });
    if (tags.length > MAX_TAGS) {
        errors.push({ field: 'tags', code: 'too_many', message: 'At most ' + MAX_TAGS + ' tags per video.' });
    }
    return tags.sort();
}

/** Returns { link, title, notes, tags, source, status, progress } or throws ValidationError. */
function parseVideoInput(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw ValidationError.single('body', 'invalid_type', 'Send a JSON object.');
    }
    const errors = [];
    Object.keys(body).forEach((key) => {
        if (FIELDS.indexOf(key) === -1) {
            errors.push({ field: key, code: 'unknown_field', message: 'Unknown field "' + key + '".' });
        }
    });

    let link = null;
    try {
        link = canonicalize(body.url);
    } catch (error) {
        if (!(error instanceof ValidationError)) {
            throw error;
        }
        errors.push.apply(errors, error.details.fields);
    }

    const status = body.status === undefined ? 'unwatched' : body.status;
    if (STATUSES.indexOf(status) === -1) {
        errors.push({ field: 'status', code: 'invalid_status', message: 'status must be one of: ' + STATUSES.join(', ') + '.' });
    }

    const progress = body.progress === undefined ? 0 : body.progress;
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
        errors.push({ field: 'progress', code: 'invalid_progress', message: 'progress must be a whole percentage from 0 to 100.' });
    }

    const result = {
        link: link,
        title: optionalText(body, 'title', errors),
        notes: optionalText(body, 'notes', errors),
        source: optionalText(body, 'source', errors),
        tags: normalizeTags(body.tags, errors),
        status: status,
        progress: progress
    };
    if (errors.length) {
        throw new ValidationError(errors);
    }
    return result;
}

module.exports = { parseVideoInput, STATUSES };
