import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Draft, STATUSES, draftOf } from '../core/model';
import { Library } from '../library';

const PLAYERS = /^https:\/\/(www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\/[\w?=#-]+$/;
const blank = (): Draft =>
  ({ url: '', title: '', notes: '', source: '', tags: [], status: 'unwatched', progress: 0 });

@Component({
  imports: [FormsModule, RouterLink],
  template: `
    @if (id() && !video()) {
      <p>That video is not in your library. It may have just synced. <a routerLink="/">Back to the library</a></p>
    } @else {
      <h1>{{ id() ? 'Edit video' : 'Save a video' }}</h1>
      @if (embed(); as source) {
        <iframe [src]="source" [title]="draft.title" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      }
      <form (ngSubmit)="save()">
        <label>Link <input name="url" [(ngModel)]="draft.url" required maxlength="2048"></label>
        <label>Title <input name="title" [(ngModel)]="draft.title" maxlength="200" placeholder="Filled in from the link"></label>
        <label>Tags, separated by commas <input name="tags" [(ngModel)]="tags"></label>
        <label>Found via <input name="source" [(ngModel)]="draft.source" maxlength="100"></label>
        <label>Status
          <select name="status" [(ngModel)]="draft.status">
            @for (s of statuses; track s.value) { <option [value]="s.value">{{ s.label }}</option> }
          </select>
        </label>
        <label>Watched, percent <input name="progress" type="number" min="0" max="100" step="1" [(ngModel)]="draft.progress"></label>
        <label>Notes <textarea name="notes" rows="4" [(ngModel)]="draft.notes" maxlength="2000"></textarea></label>
        <p class="actions">
          <button type="submit" class="primary" [disabled]="!draft.url.trim()">Save</button>
          @if (id()) {
            @if (confirming()) {
              <button type="button" class="danger" (click)="remove()">Yes, delete</button>
              <button type="button" (click)="confirming.set(false)">Keep it</button>
            } @else {
              <button type="button" (click)="confirming.set(true)">Delete</button>
            }
          }
          <a routerLink="/">Cancel</a>
        </p>
      </form>
    }
  `,
})
export class EditView {
  readonly id = input<string>();
  private readonly library = inject(Library);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly statuses = STATUSES;
  protected readonly confirming = signal(false);
  protected readonly video = computed(() => this.library.videos().find((v) => v.id === this.id()));
  private readonly embedUrl = computed(() => this.video()?.embedUrl ?? null);
  /** Only the two known players are ever trusted as frame sources. */
  protected readonly embed = computed(() => {
    const url = this.embedUrl();
    return url && PLAYERS.test(url) ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });
  protected draft = blank();
  protected tags = '';
  private loaded: string | undefined;

  constructor() {
    // Fill the form once per record, so a background sync never discards typing.
    effect(() => {
      const video = this.video();
      if (video && this.loaded !== video.id) {
        this.loaded = video.id;
        this.draft = draftOf(video);
        this.tags = video.tags.join(', ');
      }
    });
  }

  protected async save(): Promise<void> {
    const tags = this.tags.split(',').map((tag) => tag.trim()).filter(Boolean);
    const progress = Math.min(100, Math.max(0, Math.round(this.draft.progress || 0)));
    await this.library.save(this.id(), { ...this.draft, tags, progress });
    await this.router.navigateByUrl('/');
  }

  protected async remove(): Promise<void> {
    const id = this.id();
    if (id) {
      await this.library.remove(id);
      await this.router.navigateByUrl('/');
    }
  }
}
