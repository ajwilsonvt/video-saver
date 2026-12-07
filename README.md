# Video Saver

**JavaScript · MongoDB · Express 4 · AngularJS 1.6 · Node.js · Bootstrap 3**

A personal library of video links. Paste a YouTube, Vimeo or any other web link. Video Saver turns it into one canonical reference, refuses duplicates, fills in a title, and lets you tag, annotate and track what you've watched. It stores **links and notes only**; it never downloads or rehosts media.

## Requirements

- Node.js 6.13+ and npm
- MongoDB 3.4+ only for persistent storage. By default the app runs on a seeded in-memory store.

## Run

```sh
npm install
npm run dev       # demo mode: sample library, no database, opens http://localhost:3000
```

For persistent storage, copy `.env.example` to `.env` and set `VIDEO_SAVER_STORE=mongo` and `MONGODB_URI`. Run `npm run seed` to add the sample library. Set `VIDEO_SAVER_METADATA=oembed` to fetch real titles from YouTube and Vimeo.

## Test

```sh
npm test          # canonicalizer, validation, metadata, store contract, HTTP API
npm run lint
```

## Layout

```
server/index.js         composition root
server/src/domain/      URL canonicalizer, provider rules, input validation (no I/O)
server/src/store/       VideoStore: memory and MongoDB implementations
server/src/metadata/    title lookup: offline demo and allowlisted oEmbed
server/src/routes/      Express adapter for /api
client/                 AngularJS single-page client, served by Express
```

[How it works](docs/DEEP_DIVE.md)
