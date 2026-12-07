import { Component, inject } from '@angular/core';
import { FieldRow, compareFields } from '../core/compare';
import { Problem } from '../core/model';
import { Library } from '../library';

interface Side {
  heading: string;
  rows: FieldRow[];
  choice: 'mine' | 'server';
  action: string | null;
}

@Component({
  template: `
    <h1>Needs a decision</h1>
    @for (problem of library.problems(); track problem.id) {
      <section>
        <p>{{ problem.message }}</p>
        <div class="versions">
          @for (side of sides(problem); track side.choice) {
            <div>
              <h2>{{ side.heading }}</h2>
              @if (side.rows.length) {
                <dl class="fields">
                  @for (row of side.rows; track row.label) {
                    <div [class.differs]="row.differs">
                      <dt>{{ row.label }}@if (row.differs) {<span class="visually-hidden"> (differs)</span>}</dt>
                      <dd>{{ row.value || '—' }}</dd>
                    </div>
                  }
                </dl>
              } @else {
                <p class="muted">Deleted</p>
              }
              @if (side.action) {
                <button type="button" (click)="library.choose(problem.id, side.choice)">{{ side.action }}</button>
              }
            </div>
          }
        </div>
      </section>
    } @empty {
      <p>Everything is in step.</p>
    }
  `,
})
export class ProblemsView {
  protected readonly library = inject(Library);

  protected sides(problem: Problem): Side[] {
    const rejected = problem.reason === 'rejected';
    return [
      { heading: 'Yours', rows: compareFields(problem.mine, problem.server), choice: 'mine',
        action: rejected ? null : 'Keep mine' },
      { heading: 'Server', rows: compareFields(problem.server, problem.mine), choice: 'server',
        action: rejected ? 'Discard my change' : 'Keep server copy' },
    ];
  }
}
