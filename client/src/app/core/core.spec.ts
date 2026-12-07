import { describe, expect, it } from 'vitest';
import { Draft, Op, State, Video, emptyState } from './model';
import { Reply, enqueue, resolve, settle, visible } from './outbox';
import { compareFields } from './compare';
import { recommend } from './recommend';
import { Repository, Transport, sync } from './sync';

const draft = (title: string): Draft =>
  ({ url: 'https://vimeo.com/1', title, notes: '', source: '', tags: [], status: 'unwatched', progress: 0 });

const video = (id: string, extra: Partial<Video> = {}): Video => ({
  ...draft(id), id, version: 1, provider: 'vimeo', embedUrl: null,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', ...extra,
});

function memory(initial: State): Repository {
  let state = initial;
  return {
    read: async () => state,
    update: async (change) => (state = change(state)),
  };
}

function server(replies: (Reply | Error)[], sent: Op[]): Transport {
  return {
    list: async () => [],
    send: async (op) => {
      sent.push(op);
      const reply = replies.shift();
      if (!reply || reply instanceof Error) {
        throw reply ?? new Error('unexpected');
      }
      return reply;
    },
  };
}

describe('outbox', () => {
  it('shows queued creates, edits and deletes over the snapshot', () => {
    let state: State = { ...emptyState(), videos: [video('a'), video('b')] };
    state = enqueue(state, 'a', draft('edited'), 'k1');
    state = enqueue(state, 'b', null, 'k2');
    state = enqueue(state, 'local-1', draft('new'), 'k3');
    expect(visible(state, '2026-02-01T00:00:00Z').map((v) => v.title)).toEqual(['new', 'edited']);
  });

  it('still deletes a record whose create was already on its way', () => {
    let state = enqueue(enqueue(emptyState(), 'local-1', draft('x'), 'k1'), 'local-1', null, 'k2');
    expect(visible(state)).toEqual([]);
    state = settle(state, state.outbox[0]!, { kind: 'saved', video: video('abc') });
    expect(state.outbox).toEqual([{ key: 'k2', id: 'abc', baseVersion: 1, draft: null }]);
    expect(visible(state)).toEqual([]);
  });

  it('chains later writes onto the saved id and version', () => {
    let state = enqueue(enqueue(emptyState(), 'local-1', draft('x'), 'k1'), 'local-1', draft('y'), 'k2');
    state = settle(state, state.outbox[0]!, { kind: 'saved', video: video('abc', { version: 1 }) });
    expect(state.outbox).toEqual([{ key: 'k2', id: 'abc', baseVersion: 1, draft: draft('y') }]);
  });

  it('holds both copies on conflict until the user chooses', () => {
    let state: State = { ...emptyState(), videos: [video('a')] };
    state = enqueue(enqueue(state, 'a', draft('first'), 'k1'), 'a', draft('second'), 'k2');
    state = settle(state, state.outbox[0]!, { kind: 'conflict', server: video('a', { version: 4, title: 'theirs' }) });
    expect(state.outbox).toEqual([]);
    expect(state.problems[0]?.mine?.title).toBe('second');
    expect(visible(state)[0]?.title).toBe('theirs');
    expect(resolve(state, 'a', 'server', 'k3', 'local-2').outbox).toEqual([]);
    expect(resolve(state, 'a', 'mine', 'k3', 'local-2').outbox)
      .toEqual([{ key: 'k3', id: 'a', baseVersion: 4, draft: draft('second') }]);
  });

  it('can recreate an edit of a record deleted elsewhere', () => {
    let state: State = enqueue({ ...emptyState(), videos: [video('a')] }, 'a', draft('keep'), 'k1');
    state = settle(state, state.outbox[0]!, { kind: 'gone' });
    expect(resolve(state, 'a', 'mine', 'k2', 'local-9').outbox[0]?.id).toBe('local-9');
  });
});

describe('sync', () => {
  it('keeps the same key queued until the server answers', async () => {
    const repository = memory(enqueue(emptyState(), 'local-1', draft('x'), 'k1'));
    const sent: Op[] = [];
    await expect(sync(repository, server([new Error('offline')], sent))).rejects.toThrow('offline');
    await sync(repository, server([{ kind: 'saved', video: video('abc') }], sent));
    expect(sent.map((op) => op.key)).toEqual(['k1', 'k1']);
    expect((await repository.read()).outbox).toEqual([]);
  });
});

describe('recommend', () => {
  it('ranks by shared tags and explains the score', () => {
    const ranked = recommend([
      video('seen', { status: 'watched', tags: ['animation', 'short'] }),
      video('other', { tags: ['news'] }),
      video('match', { tags: ['animation'] }),
    ]);
    expect(ranked.map((s) => s.video.id)).toEqual(['match', 'other']);
    expect(ranked[0]?.reasons[0]).toContain('animation');
  });
});

describe('compareFields', () => {
  it('marks only the fields that differ from the other side', () => {
    const rows = compareFields(draft('Mine'), draft('Theirs'));
    expect(rows.filter((row) => row.differs).map((row) => row.label)).toEqual(['Title']);
    expect(rows.find((row) => row.label === 'Title')?.value).toBe('Mine');
  });

  it('marks every field against a deleted copy and shows nothing for one', () => {
    expect(compareFields(draft('Mine'), null).every((row) => row.differs)).toBe(true);
    expect(compareFields(null, draft('Mine'))).toEqual([]);
  });
});
