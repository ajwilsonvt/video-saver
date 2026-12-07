export type Status = 'unwatched' | 'watching' | 'watched';

export const STATUSES: readonly { value: Status; label: string }[] = [
  { value: 'unwatched', label: 'To watch' },
  { value: 'watching', label: 'Watching' },
  { value: 'watched', label: 'Watched' },
];

/** The fields a user edits; also the body of every write. */
export interface Draft {
  url: string;
  title: string;
  notes: string;
  source: string;
  tags: string[];
  status: Status;
  progress: number;
}

export interface Video extends Draft {
  id: string;
  version: number;
  provider: string;
  embedUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A write that has not reached the server. A null draft means delete. */
export interface Op {
  key: string;
  id: string;
  baseVersion: number;
  draft: Draft | null;
}

/** A write the server refused. The user decides what happens to it. */
export interface Problem {
  id: string;
  mine: Draft | null;
  server: Video | null;
  reason: 'conflict' | 'gone' | 'rejected';
  message: string;
}

export interface State {
  videos: Video[];
  outbox: Op[];
  problems: Problem[];
}

export const emptyState = (): State => ({ videos: [], outbox: [], problems: [] });

export const isLocalId = (id: string): boolean => id.startsWith('local-');

export function draftOf(video: Draft): Draft {
  const { url, title, notes, source, tags, status, progress } = video;
  return { url, title, notes, source, tags: [...tags], status, progress };
}
