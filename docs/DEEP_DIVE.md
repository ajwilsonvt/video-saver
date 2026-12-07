# How Video Saver works

Video Saver is a MEAN-stack app (MongoDB, Express, Angular, Node.js) for saving links to videos with titles, notes, tags, and watch status. The interesting engineering sits around one deceptively simple input, **a URL the user pastes**. That URL has to be recognized, normalized, deduplicated, enriched with a title, and embedded safely, without ever letting the server be tricked into requesting something it shouldn't. This document explains how each piece does its part.

## 1. One link, many spellings

The same YouTube video can arrive as any of these:

```
https://www.youtube.com/watch?v=aqz-KE-bpKQ
youtu.be/aqz-KE-bpKQ?si=tracking
https://m.youtube.com/watch?app=desktop&v=aqz-KE-bpKQ
https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ
https://www.youtube.com/shorts/aqz-KE-bpKQ
```

`server/src/domain/canonicalize.js` reduces every one of them to the same canonical form:

```
https://www.youtube.com/watch?v=aqz-KE-bpKQ
```

1. **Parse with the WHATWG `URL` class**, the same parser browsers use. A missing scheme gets `https://`, so pasted `youtu.be/…` links work. The URL parser also normalizes obfuscated hosts: `http://2130706433/` and `http://0x7f.1/` both become `127.0.0.1` before any check runs.
2. **Match the hostname against fixed provider sets** (`youtu.be`, `m.youtube.com`, `player.vimeo.com`, …), then pull out the video id with provider-specific path rules.
3. **Validate the id strictly.** YouTube ids are exactly 11 characters of `[A-Za-z0-9_-]`; Vimeo ids are digits. A channel page or `vimeo.com/about` is rejected with `invalid_video_id` instead of being saved as a broken video.
4. **Keep meaning, drop noise.** A start time survives in every format YouTube uses (`t=90`, `t=1m30s`, `start=90`) and is normalized to `&t=90s`. Tracking parameters (`si`, `feature`, `utm_*`, `fbclid`) and fragments are dropped.

Links to any other site become **plain links**: hostname lowercased, tracking parameters removed, never embedded.

Because equivalent inputs produce identical strings, deduplication is a single lookup on `canonicalUrl`, backed by a unique index in MongoDB. A second save returns `409 duplicate_link` along with the existing video's id, and the client offers to open it.

## 2. Refusing unsafe links

A link library is a classic **server-side request forgery** target. If the server fetches whatever URL it is given, an attacker can make it request `http://169.254.169.254/` (cloud credentials) or an admin page on `localhost`. Video Saver applies defense in depth:

- **Validation rejects hostile input outright**, with a specific code:

  | Input | Code |
  |---|---|
  | `javascript:`, `data:`, `file:`, `ftp:` | `unsupported_scheme` |
  | `user:pass@host`, including the `youtube.com@evil.example` trick | `credentials_in_url` |
  | IPv4/IPv6 literals, including decimal and hex spellings | `ip_address_not_allowed` |
  | `localhost`, single-label hosts, `.local`, `.internal`, … | `private_host` |
  | any explicit port | `port_not_allowed` |

- **The metadata fetcher never uses the user's host.** Even if a hostile link got past validation, nothing fetches it. See the next section.
- **Lookalike domains are visible.** Internationalized hostnames are stored in punycode, so `yоutube.com` with a Cyrillic "о" shows up as `xn--…` and is treated as an ordinary link, not as YouTube.

The test suite enumerates these cases as a table, so a regression in any rule fails a named test.

## 3. Metadata without trusting the network

Titles come through a **metadata port** with two implementations, chosen in one place by `VIDEO_SAVER_METADATA`:

- **`demo`** (default) is offline and deterministic: "YouTube video aqz-KE-bpKQ". The app is fully usable without network access.
- **`oembed`** asks the provider for the real title, under strict rules:
  - Only two **hard-coded endpoints** are contacted: YouTube's and Vimeo's oEmbed APIs. The user's link is passed as an encoded query parameter; its host is never connected to.
  - **Redirects are not followed.** Any non-200 status counts as "unavailable".
  - A 3-second timeout and a 64 KB response cap.
  - The response is schema-checked. The title must be a string and is truncated. A thumbnail is kept only if it comes from the provider's own image CDN (`i.ytimg.com`, `i.vimeocdn.com`).
  - **Every failure resolves instead of rejecting**, so saving a link never depends on a third party being up.

The HTTP getter is injectable. The tests check which URL would be requested and feed hostile responses without touching the network.

## 4. Embeds built from ids, never from input

The original prototype passed the stored URL through `$sce.trustAsResourceUrl` into an iframe, so any saved URL could be framed. Now:

- The server **builds** embed URLs from the validated provider and id, and never stores them: `https://www.youtube-nocookie.com/embed/<id>` (YouTube's privacy-enhanced domain) or `https://player.vimeo.com/video/<id>`.
- The Angular client trusts a frame source only if it matches those two player prefixes. Anything else stays untrusted and Angular refuses to bind it.
- A **Content-Security-Policy** header limits `frame-src` to the same two players, scripts and styles to this origin, and images to the provider CDNs.

That is three independent layers, and each one alone would stop a hostile iframe.

## 5. Ports, adapters, and demo mode

Persistence uses the same pattern as metadata. A **`VideoStore`** interface (list, get, findByCanonicalUrl, create, update, remove, tags) has two implementations:

- **memory** (default): a `Map` seeded with sample links at startup. Ids are 24 hex characters, like MongoDB ObjectIds, so routes and the client treat both stores the same.
- **mongo**: a Mongoose model with a unique `canonicalUrl` index and a tag index. Queries use typed values only: tags and statuses are coerced to strings and search text is regex-escaped. A request body like `{"$gt": ""}` can therefore never become a query operator.

Filtering rules live in one shared module, so both stores agree on what "tag", "status" and "text search" mean. A **contract test** runs the same behavior suite against each store; the MongoDB run is enabled by `TEST_MONGODB_URI`. `server/index.js` is the only file that knows which implementations are in use.

## 6. One validation boundary, one error shape

`parseVideoInput` validates every create and update body before anything else happens:

- **Unknown fields are rejected**, not ignored, so a typo like `stauts` fails loudly.
- Text is trimmed and length-limited. Tags are lowercased, dash-joined, deduplicated, sorted, and capped at 10.
- **All problems are reported at once**, so a form can highlight every bad field in one round trip.

Every error the API returns has the same shape:

```json
{ "error": "validation_failed", "message": "Some fields are invalid.",
  "fields": [{ "field": "url", "code": "ip_address_not_allowed", "message": "…" }] }
```

The same shape covers malformed JSON (`400`), the wrong content type (`415`), oversized bodies (`413`, with a 10 KB limit), unknown ids and routes (`404`), and duplicates (`409`). Unexpected exceptions are logged and returned as a generic `500` with no stack trace.

## 7. Local first, with an outbox

The client is current Angular with standalone components and signals. AngularJS reached end of life in January 2022 and no longer receives security fixes.

Views never write to the server directly. A write goes into an **outbox** in IndexedDB and appears on screen at once, because the visible library is the last server snapshot with the queued writes applied on top. A sync drains the outbox in order whenever the app starts, a change is made, or the browser comes back online. Snapshot, outbox and open problems are one IndexedDB document, so they cannot disagree, and a Web Lock keeps two tabs from interleaving. A service worker caches the app shell so the page itself opens offline.

A record created offline gets a temporary `local-…` id. When the server answers, later queued writes are rewritten to the real id and new version. A delete queued behind a create is still sent, because the create may already be on its way.

## 8. Replays that are safe

A lost response is the classic offline trap: the server saved the change but the client does not know. Each queued write carries an `Idempotency-Key`. The server remembers the successful reply under that key and returns it again instead of running the write twice. Reusing a key for a different request is refused with `422`, and simultaneous repeats wait for the first. The memory store keeps the latest 1,000 receipts; MongoDB expires them after seven days.

## 9. Conflicts are shown, never merged

Every record has a version number. `PUT` and `DELETE` must send it in `If-Match`; a missing header is `428`. The store compares and writes in one operation. A stale write returns `409 version_conflict` with the server's copy.

**The rule:** nothing is merged. The client shows both copies side by side and the user keeps one. "Keep mine" sends it again against the server's new version. If the record was deleted elsewhere, "keep mine" recreates it. A change the server refuses outright (a duplicate or invalid link) can only be discarded. **Export JSON** is the escape hatch before discarding anything, and **Import** adds back entries whose link is not listed.

Data saved by the earlier version gets `version: 1` when the MongoDB store connects.

## 10. Explainable "watch next"

Progress is a percentage the user enters; no third-party player API is used. Unwatched videos are scored as `0.6 × tag similarity + 0.25 × provider share + 0.15 × recency`, where tag similarity is the best Jaccard index against the five most recently updated watched videos. Each suggestion lists the terms that produced its score, and ties break on id, so the order is deterministic.

## 11. How it's tested

Server tests use `node:test` and the built-in `fetch` against the real Express app on an ephemeral port: replayed creates, updates and deletes, key reuse, stale writes, and the error shapes. A store contract runs against memory, and against MongoDB when `TEST_MONGODB_URI` is set. Client tests cover the outbox, conflict choices, retry after a network failure and the ranking with plain Vitest, because that code has no Angular dependency. Components, IndexedDB and the service worker have no automated test.
