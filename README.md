# Video Saver

**MongoDB · Express 5 · Angular 22 · Node.js · pnpm**

A personal library of video links. Paste a YouTube, Vimeo or any other web link. Video Saver turns it into one canonical reference, refuses duplicates, fills in a title, and lets you tag, annotate and track what you've watched, online or off. It stores **links and notes only**; it never downloads or rehosts media.

## Requirements

- Node.js 24.15+ and pnpm to build and run. No packaged runtime is supplied.
- MongoDB only for persistent storage. By default the app runs on a seeded in-memory store.

## Run

```sh
pnpm install
pnpm dev          # builds, serves seeded demo data and opens http://localhost:3000
```

For persistent storage, copy `.env.example` to `.env` and set `VIDEO_SAVER_STORE=mongo` and `MONGODB_URI`. Run `pnpm seed` to add the sample library. Set `VIDEO_SAVER_METADATA=oembed` to fetch real titles from YouTube and Vimeo.

## Test

```sh
pnpm test         # server (node:test) and client (Vitest)
pnpm lint
pnpm typecheck
```

## Layout

```
server/index.js         composition root
server/src/domain/      URL canonicalizer, provider rules, input validation (no I/O)
server/src/store/       VideoStore: memory and MongoDB implementations
server/src/metadata/    title lookup: offline demo and allowlisted oEmbed
server/src/routes/      Express adapter for /api, idempotent replay
client/src/app/core/    outbox, sync, IndexedDB and recommendations (framework-free)
client/src/app/views/   Angular standalone components
```

[How it works](docs/DEEP_DIVE.md)
