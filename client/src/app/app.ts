import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Library } from './library';

type Theme = 'system' | 'light' | 'dark';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#/" (click)="$event.preventDefault(); main.focus()">Skip to content</a>
    <header>
      <nav aria-label="Main">
        <a routerLink="/" routerLinkActive="current" [routerLinkActiveOptions]="{ exact: true }">Library</a>
        <a routerLink="/next" routerLinkActive="current">Watch next</a>
        @if (library.problems().length) {
          <a routerLink="/problems" routerLinkActive="current">Decide ({{ library.problems().length }})</a>
        }
        <a routerLink="/new" class="button primary">Save a video</a>
      </nav>
      <button type="button" (click)="cycleTheme()">Theme: {{ theme() }}</button>
    </header>
    <p class="status" aria-live="polite">
      @if (library.offline()) { Offline. Changes are kept on this device. }
      @if (library.pending()) { {{ library.pending() }} waiting to sync. }
    </p>
    @if (library.error()) { <p role="alert">{{ library.error() }}</p> }
    <main #main tabindex="-1">
      @if (library.ready()) { <router-outlet /> } @else { <p>Loading your library…</p> }
    </main>
  `,
})
export class App {
  protected readonly library = inject(Library);
  protected readonly theme = signal<Theme>((localStorage.getItem('theme') as Theme | null) ?? 'system');

  constructor() {
    this.apply(this.theme());
  }

  protected cycleTheme(): void {
    const order: Theme[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(this.theme()) + 1) % order.length] ?? 'system';
    this.theme.set(next);
    localStorage.setItem('theme', next);
    this.apply(next);
  }

  private apply(theme: Theme): void {
    document.documentElement.dataset['theme'] = theme;
  }
}
