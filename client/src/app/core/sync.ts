/* Drains the outbox in order and refreshes the server snapshot. */
import { Op, State, Video } from './model';
import { Reply, settle } from './outbox';

export interface Transport {
  /** Throws when the server cannot be reached, so the write stays queued. */
  send(op: Op): Promise<Reply>;
  list(): Promise<Video[]>;
}

export interface Repository {
  read(): Promise<State>;
  /** Applies a change atomically with respect to other changes. */
  update(change: (state: State) => State): Promise<State>;
}

export async function sync(repository: Repository, transport: Transport): Promise<State> {
  for (;;) {
    const [op] = (await repository.read()).outbox;
    if (!op) {
      break;
    }
    const reply = await transport.send(op);
    await repository.update((state) => settle(state, op, reply));
  }
  const videos = await transport.list();
  return repository.update((state) => ({ ...state, videos }));
}
