'use strict';

/*
 * MongoDB VideoStore using Mongoose. A unique index on canonicalUrl backs the
 * duplicate check, and every query uses typed values, never raw user objects,
 * so operator injection ({"$gt": ""}) is impossible.
 */
const mongoose = require('mongoose');
const { escapeRegExp } = require('./filters');

mongoose.Promise = global.Promise;

const VideoSchema = new mongoose.Schema({
    title: { type: String, required: true, maxlength: 200 },
    canonicalUrl: { type: String, required: true, unique: true, maxlength: 2048 },
    provider: { type: String, required: true, enum: ['youtube', 'vimeo', 'link'] },
    providerId: { type: String, default: null },
    startSeconds: { type: Number, default: null },
    host: { type: String, required: true },
    notes: { type: String, default: '', maxlength: 2000 },
    source: { type: String, default: '', maxlength: 100 },
    tags: { type: [String], index: true },
    status: { type: String, required: true, enum: ['unwatched', 'watching', 'watched'] },
    thumbnailUrl: { type: String, default: null },
    metadataSource: { type: String, default: null }
}, { timestamps: true });

function plain(document) {
    if (!document) {
        return null;
    }
    const video = document.toObject();
    video.id = String(video._id);
    delete video._id;
    delete video.__v;
    return video;
}

function createMongoStore(uri) {
    const connection = mongoose.createConnection(uri);
    const Video = connection.model('Video', VideoSchema);
    const validId = (id) => mongoose.Types.ObjectId.isValid(id);

    return {
        list(filter) {
            const query = {};
            const f = filter || {};
            if (f.tag) {
                query.tags = String(f.tag);
            }
            if (f.status) {
                query.status = String(f.status);
            }
            if (f.q) {
                const pattern = new RegExp(escapeRegExp(String(f.q)), 'i');
                query.$or = [{ title: pattern }, { notes: pattern }, { source: pattern }, { canonicalUrl: pattern }];
            }
            return Video.find(query).sort({ createdAt: -1, _id: -1 }).exec().then((docs) => docs.map(plain));
        },
        get(id) {
            return validId(id) ? Video.findById(id).exec().then(plain) : Promise.resolve(null);
        },
        findByCanonicalUrl(url) {
            return Video.findOne({ canonicalUrl: String(url) }).exec().then(plain);
        },
        create(fields) {
            return Video.create(fields).then(plain);
        },
        update(id, fields) {
            if (!validId(id)) {
                return Promise.resolve(null);
            }
            return Video.findByIdAndUpdate(id, { $set: fields }, { new: true, runValidators: true }).exec().then(plain);
        },
        remove(id) {
            if (!validId(id)) {
                return Promise.resolve(false);
            }
            return Video.findByIdAndRemove(id).exec().then((doc) => Boolean(doc));
        },
        tags() {
            return Video.aggregate([
                { $unwind: '$tags' },
                { $group: { _id: '$tags', count: { $sum: 1 } } },
                { $sort: { _id: 1 } }
            ]).exec().then((rows) => rows.map((row) => ({ tag: row._id, count: row.count })));
        },
        close() {
            return connection.close();
        }
    };
}

module.exports = { createMongoStore };
