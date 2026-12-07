'use strict';

/*
 * MongoDB VideoStore using Mongoose. A unique index on canonicalUrl backs the
 * duplicate check, and every query uses typed values, never raw user objects,
 * so operator injection ({"$gt": ""}) is impossible.
 */
const mongoose = require('mongoose');
const { escapeRegExp } = require('./filters');

const RECEIPT_SECONDS = 7 * 24 * 60 * 60;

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
    metadataSource: { type: String, default: null },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    version: { type: Number, default: 1 }
}, { timestamps: true });

const ReceiptSchema = new mongoose.Schema({
    _id: String,
    fingerprint: String,
    reply: mongoose.Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now, expires: RECEIPT_SECONDS }
});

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
    const Receipt = connection.model('Receipt', ReceiptSchema);
    // Documents saved before versioning start at version 1.
    const migrated = connection.asPromise().then(() =>
        Video.updateMany({ version: { $exists: false } }, { $set: { version: 1, progress: 0 } }));
    migrated.catch(() => {});
    const validId = (id) => mongoose.Types.ObjectId.isValid(id);

    return {
        async list(filter) {
            await migrated;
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
            return (await Video.find(query).sort({ createdAt: -1, _id: -1 })).map(plain);
        },
        async get(id) {
            await migrated;
            return validId(id) ? plain(await Video.findById(id)) : null;
        },
        async findByCanonicalUrl(url) {
            return plain(await Video.findOne({ canonicalUrl: String(url) }));
        },
        async create(fields) {
            return plain(await Video.create(fields));
        },
        async update(id, fields, version) {
            if (!validId(id)) {
                return null;
            }
            return plain(await Video.findOneAndUpdate({ _id: id, version: version },
                { $set: fields, $inc: { version: 1 } }, { returnDocument: 'after', runValidators: true }));
        },
        async remove(id, version) {
            return validId(id) && Boolean(await Video.findOneAndDelete({ _id: id, version: version }));
        },
        async getReceipt(key) {
            const receipt = await Receipt.findById(key).lean();
            return receipt ? { fingerprint: receipt.fingerprint, reply: receipt.reply } : null;
        },
        async putReceipt(key, receipt) {
            await Receipt.replaceOne({ _id: key }, receipt, { upsert: true });
        },
        tags() {
            return Video.aggregate([
                { $unwind: '$tags' },
                { $group: { _id: '$tags', count: { $sum: 1 } } },
                { $sort: { _id: 1 } }
            ]).then((rows) => rows.map((row) => ({ tag: row._id, count: row.count })));
        },
        close() {
            return connection.close();
        }
    };
}

module.exports = { createMongoStore };
