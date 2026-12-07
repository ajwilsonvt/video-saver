import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { recommend } from '../core/recommend';
import { Library } from '../library';

@Component({
  imports: [RouterLink],
  template: `
    <h1>Watch next</h1>
    <ol class="cards">
      @for (suggestion of suggestions(); track suggestion.video.id) {
        <li>
          <h2><a [routerLink]="['/videos', suggestion.video.id]">{{ suggestion.video.title }}</a></h2>
          <p>Score {{ suggestion.score.toFixed(2) }}</p>
          <ul>@for (reason of suggestion.reasons; track reason) { <li>{{ reason }}</li> }</ul>
        </li>
      } @empty {
        <li class="empty">Nothing left to watch.</li>
      }
    </ol>
  `,
})
export class NextView {
  private readonly library = inject(Library);
  protected readonly suggestions = computed(() => recommend(this.library.videos()));
}
