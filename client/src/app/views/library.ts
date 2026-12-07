import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Draft, STATUSES, Video, draftOf } from '../core/model';
import { Library } from '../library';

@Component({
  imports: [RouterLink],
  template: `
    <h1>Your library</h1>
    <div class="filters">
      <label>Search <input type="search" [value]="query()" (input)="query.set(value($event))"></label>
      <label>Status
        <select (change)="status.set(value($event))">
          <option value="">Any</option>
          @for (s of statuses; track s.value) { <option [value]="s.value">{{ s.label }}</option> }
        </select>
      </label>
    </div>
    <ul class="cards">
      @for (video of shown(); track video.id) {
        <li>
          <h2><a [routerLink]="['/videos', video.id]">{{ video.title || video.url }}</a></h2>
          <p class="muted">{{ label(video) }}@if (video.progress) { · {{ video.progress }}% }</p>
          <p>@for (tag of video.tags; track tag) { <span class="chip">{{ tag }}</span> }</p>
        </li>
      } @empty {
        <li class="empty">{{ library.videos().length ? 'Nothing matches these filters.' : 'Your library is empty.' }}</li>
      }
    </ul>
    <h2>Backup</h2>
    <p class="actions">
      <button type="button" (click)="exportAll()">Export JSON</button>
      <label class="actions">Import JSON <input type="file" accept="application/json" (change)="importAll($event)"></label>
    </p>
    <p aria-live="polite">{{ message() }}</p>
  `,
})
export class LibraryView {
  protected readonly library = inject(Library);
  protected readonly statuses = STATUSES;
  protected readonly query = signal('');
  protected readonly status = signal('');
  protected readonly message = signal('');
  protected readonly shown = computed(() => {
    const needle = this.query().trim().toLowerCase();
    return this.library.videos().filter((video) =>
      (!this.status() || video.status === this.status()) &&
      [video.title, video.notes, video.source, video.url, ...video.tags].join('\n').toLowerCase().includes(needle));
  });

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected label(video: Video): string {
    const status = STATUSES.find((s) => s.value === video.status)?.label ?? video.status;
    return video.version ? status : `${status} · not synced yet`;
  }

  protected exportAll(): void {
    const json = JSON.stringify(this.library.videos().map(draftOf), null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.download = 'video-library.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  /** Adds entries whose link is not already listed; the server still validates each. */
  protected async importAll(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    try {
      const entries = JSON.parse(await file.text()) as Partial<Draft>[];
      const known = new Set(this.library.videos().map((video) => video.url));
      let added = 0;
      for (const entry of entries) {
        if (typeof entry.url !== 'string' || known.has(entry.url)) {
          continue;
        }
        known.add(entry.url);
        await this.library.save(undefined, draftOf({
          url: entry.url, title: entry.title ?? '', notes: entry.notes ?? '', source: entry.source ?? '',
          tags: Array.isArray(entry.tags) ? entry.tags : [], status: entry.status ?? 'unwatched',
          progress: entry.progress ?? 0,
        }));
        added += 1;
      }
      this.message.set(`Imported ${added} new videos.`);
    } catch {
      this.message.set('That file is not a library export.');
    }
  }
}
