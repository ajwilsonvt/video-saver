import { Injectable, computed, signal } from '@angular/core';
import { httpTransport } from './core/http-transport';
import { idbRepository } from './core/idb-repository';
import { Draft, State, emptyState } from './core/model';
import { enqueue, resolve, visible } from './core/outbox';
import { sync } from './core/sync';

const newKey = (): string => crypto.randomUUID();
const newLocalId = (): string => `local-${crypto.randomUUID()}`;

/** The one place the views read and write the library. Writes are local first. */
@Injectable({ providedIn: 'root' })
export class Library {
  private readonly repository = idbRepository();
  private readonly transport = httpTransport();
  private readonly state = signal<State>(emptyState());
  private syncing: Promise<void> | null = null;

  readonly videos = computed(() => visible(this.state()));
  readonly pending = computed(() => this.state().outbox.length);
  readonly problems = computed(() => this.state().problems);
  readonly offline = signal(false);
  readonly ready = signal(false);
  readonly error = signal('');

  constructor() {
    addEventListener('online', () => void this.sync());
    addEventListener('offline', () => this.offline.set(true));
    void this.start();
  }

  private async start(): Promise<void> {
    try {
      this.state.set(await this.repository.read());
      await this.sync();
    } catch {
      this.error.set('This browser would not open local storage, so changes cannot be saved.');
    }
    this.ready.set(true);
  }

  sync(): Promise<void> {
    this.syncing ??= navigator.locks
      .request('video-saver-sync', () => sync(this.repository, this.transport))
      .then((state) => {
        this.state.set(state);
        this.offline.set(false);
      })
      .catch(async () => {
        this.offline.set(true);
        this.state.set(await this.repository.read());
      })
      .finally(() => (this.syncing = null));
    return this.syncing;
  }

  private async change(apply: (state: State) => State): Promise<void> {
    this.state.set(await this.repository.update(apply));
    void this.sync();
  }

  /** Queues a create (no id) or an update, and returns the record's id. */
  async save(id: string | undefined, draft: Draft): Promise<string> {
    const target = id ?? newLocalId();
    await this.change((state) => enqueue(state, target, draft, newKey()));
    return target;
  }

  remove(id: string): Promise<void> {
    return this.change((state) => enqueue(state, id, null, newKey()));
  }

  choose(id: string, choice: 'mine' | 'server'): Promise<void> {
    return this.change((state) => resolve(state, id, choice, newKey(), newLocalId()));
  }
}
