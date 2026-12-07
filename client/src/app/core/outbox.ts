/* Pure rules for queued writes. Every function returns a new state. */
import { Draft, Op, Problem, State, Video } from './model';

export type Reply =
  | { kind: 'saved'; video: Video }
  | { kind: 'deleted' }
  | { kind: 'conflict'; server: Video }
  | { kind: 'gone' }
  | { kind: 'rejected'; message: string };

function placeholder(id: string, draft: Draft, now: string): Video {
  return { ...draft, id, version: 0, provider: 'pending', embedUrl: null, createdAt: now, updatedAt: now };
}

/** The library as the user should see it: server copies with queued writes applied. */
export function visible(state: State, now = new Date().toISOString()): Video[] {
  const byId = new Map(state.videos.map((video) => [video.id, video]));
  for (const op of state.outbox) {
    if (op.draft === null) {
      byId.delete(op.id);
    } else {
      const existing = byId.get(op.id);
      byId.set(op.id, existing ? { ...existing, ...op.draft } : placeholder(op.id, op.draft, now));
    }
  }
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function enqueue(state: State, id: string, draft: Draft | null, key: string): State {
  // A queued create is never dropped, even by a delete: it may already be on its way.
  const earlier = state.outbox.find((op) => op.id === id);
  const baseVersion = earlier?.baseVersion ?? state.videos.find((video) => video.id === id)?.version ?? 0;
  return { ...state, outbox: [...state.outbox, { key, id, baseVersion, draft }] };
}

function without(videos: Video[], id: string): Video[] {
  return videos.filter((video) => video.id !== id);
}

/** Folds the server's answer for one queued write into the state. */
export function settle(state: State, op: Op, reply: Reply): State {
  const rest = state.outbox.filter((queued) => queued.key !== op.key);
  if (reply.kind === 'saved') {
    const { video } = reply;
    return {
      ...state,
      videos: [video, ...without(state.videos, video.id)],
      // Later writes to the same record now build on what was just saved.
      outbox: rest.map((queued) =>
        queued.id === op.id ? { ...queued, id: video.id, baseVersion: video.version } : queued),
    };
  }
  if (reply.kind === 'deleted' || (reply.kind === 'gone' && op.draft === null)) {
    return { ...state, videos: without(state.videos, op.id), outbox: rest.filter((queued) => queued.id !== op.id) };
  }
  // The user's latest intent is what they should compare, not the first queued write.
  const latest = [...state.outbox].reverse().find((queued) => queued.id === op.id) ?? op;
  const problem: Problem = {
    id: op.id,
    mine: latest.draft,
    server: reply.kind === 'conflict' ? reply.server : null,
    reason: reply.kind,
    message: reply.kind === 'rejected' ? reply.message
      : reply.kind === 'gone' ? 'This video was deleted on the server.'
        : 'This video changed on the server while you were editing it.',
  };
  const videos = reply.kind === 'conflict' ? [reply.server, ...without(state.videos, op.id)]
    : reply.kind === 'gone' ? without(state.videos, op.id) : state.videos;
  return {
    videos,
    outbox: rest.filter((queued) => queued.id !== op.id),
    problems: [...state.problems.filter((p) => p.id !== op.id), problem],
  };
}

/** Applies the user's choice for a refused write. Nothing is merged. */
export function resolve(state: State, id: string, choice: 'mine' | 'server', key: string, newId: string): State {
  const problem = state.problems.find((p) => p.id === id);
  if (!problem) {
    return state;
  }
  const cleared = { ...state, problems: state.problems.filter((p) => p.id !== id) };
  if (choice === 'server') {
    return cleared;
  }
  if (problem.server) {
    return {
      ...cleared,
      outbox: [...cleared.outbox, { key, id, baseVersion: problem.server.version, draft: problem.mine }],
    };
  }
  return problem.mine ? enqueue(cleared, newId, problem.mine, key) : cleared;
}
