'use strict';

/* HTTP adapter for the video service: parse the request, call, map the result. */
const express = require('express');
const { ApiError } = require('../errors');
const { idempotent } = require('./idempotency');

function expectedVersion(req) {
    const match = /^"(\d{1,9})"$/.exec(req.get('If-Match') || '');
    if (!match) {
        throw new ApiError(428, 'version_required', 'Send If-Match with the version you last read, such as "3".');
    }
    return Number(match[1]);
}

function withTag(res, video) {
    return res.set('ETag', '"' + video.version + '"');
}

function videoRoutes(service, receipts) {
    const router = express.Router();
    const once = idempotent(receipts);

    router.get('/videos', async (req, res) => res.json(await service.list(req.query)));

    router.get('/videos/:id', async (req, res) => {
        const video = await service.get(req.params.id);
        withTag(res, video).json(video);
    });

    router.post('/videos', once(async (req) => {
        const video = await service.create(req.body);
        return { status: 201, location: '/api/videos/' + video.id, body: video };
    }));

    router.put('/videos/:id', once(async (req) => ({
        status: 200,
        body: await service.update(req.params.id, req.body, expectedVersion(req))
    })));

    router.delete('/videos/:id', once(async (req) => {
        await service.remove(req.params.id, expectedVersion(req));
        return { status: 204 };
    }));

    router.get('/tags', async (req, res) => res.json(await service.tags()));

    router.post('/resolve', async (req, res) => res.json(await service.resolve(req.body && req.body.url)));

    return router;
}

module.exports = { videoRoutes };
