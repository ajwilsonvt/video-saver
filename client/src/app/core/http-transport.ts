import { Op, Video, isLocalId } from './model';
import { Reply } from './outbox';
import { Transport } from './sync';

interface ErrorBody {
  error?: string;
  message?: string;
  current?: Video;
  fields?: { message: string }[];
}

export function httpTransport(request: typeof fetch = (...args) => fetch(...args)): Transport {
  return {
    async list(): Promise<Video[]> {
      const response = await request('/api/videos', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('The library could not be loaded.');
      }
      return (await response.json()) as Video[];
    },

    async send(op: Op): Promise<Reply> {
      const create = op.draft !== null && isLocalId(op.id);
      const headers: Record<string, string> = { 'Idempotency-Key': op.key };
      if (!create) {
        headers['If-Match'] = `"${op.baseVersion}"`;
      }
      if (op.draft) {
        headers['Content-Type'] = 'application/json';
      }
      const response = await request(create ? '/api/videos' : `/api/videos/${encodeURIComponent(op.id)}`, {
        method: create ? 'POST' : op.draft ? 'PUT' : 'DELETE',
        headers,
        body: op.draft ? JSON.stringify(op.draft) : undefined,
      });
      if (response.status >= 500) {
        throw new Error('The server had a problem; the change stays queued.');
      }
      if (response.status === 204) {
        return { kind: 'deleted' };
      }
      const body = (await response.json()) as Video & ErrorBody;
      if (response.ok) {
        return { kind: 'saved', video: body };
      }
      if (body.error === 'version_conflict' && body.current) {
        return { kind: 'conflict', server: body.current };
      }
      if (response.status === 404) {
        return { kind: 'gone' };
      }
      const detail = body.fields?.map((field) => field.message).join(' ');
      return { kind: 'rejected', message: detail || body.message || 'The server refused this change.' };
    },
  };
}
