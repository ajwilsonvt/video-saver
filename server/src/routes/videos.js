'use strict';

/* HTTP adapter for the video service: parse the request, call, map the result. */
const express = require('express');

function asyncRoute(handler) {
    return (req, res, next) => {
        Promise.resolve().then(() => handler(req, res)).catch(next);
    };
}

function videoRoutes(service) {
    const router = express.Router();

    router.get('/videos', asyncRoute((req, res) =>
        service.list(req.query).then((videos) => res.json(videos))));

    router.get('/videos/:id', asyncRoute((req, res) =>
        service.get(req.params.id).then((video) => res.json(video))));

    router.post('/videos', asyncRoute((req, res) =>
        service.create(req.body).then((video) => res.status(201).location('/api/videos/' + video.id).json(video))));

    router.put('/videos/:id', asyncRoute((req, res) =>
        service.update(req.params.id, req.body).then((video) => res.json(video))));

    router.delete('/videos/:id', asyncRoute((req, res) =>
        service.remove(req.params.id).then(() => res.status(204).end())));

    router.get('/tags', asyncRoute((req, res) =>
        service.tags().then((tags) => res.json(tags))));

    router.post('/resolve', asyncRoute((req, res) =>
        service.resolve(req.body && req.body.url).then((preview) => res.json(preview))));

    return router;
}

module.exports = { videoRoutes };
