import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import type { ReadingOrder } from '@librarium/shared';
import { Api } from '../../core/api';
import { formatDuration, seriesLabel } from '../../core/format';
import { Cover } from '../../shared/cover';

@Component({
  selector: 'app-reading-order',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule, Cover],
  template: `
    @if (order(); as o) {
      <div class="page">
        <div class="page-header">
          <a mat-icon-button [routerLink]="['/collections', id()]" matTooltip="Back to collection"><mat-icon>arrow_back</mat-icon></a>
          <h1>{{ o.tree.collection.name }}</h1>
          <span class="spacer"></span>
          <a mat-stroked-button [routerLink]="['/collections', id(), 'flowchart']"><mat-icon>account_tree</mat-icon> Flowchart</a>
          <button mat-stroked-button (click)="api.downloadMarkdown(id(), o.tree.collection.name)"><mat-icon>download</mat-icon> Markdown</button>
          <button mat-stroked-button (click)="print()"><mat-icon>print</mat-icon> Print</button>
        </div>

        <div class="stats">
          <span><b>{{ o.finishedBooks }}</b> / {{ o.totalBooks }} finished</span>
          <span class="muted">{{ totalLength() }} total</span>
          <mat-progress-bar mode="determinate" [value]="o.totalBooks ? (o.finishedBooks / o.totalBooks) * 100 : 0" />
        </div>

        <ol class="rows">
          @for (r of o.rows; track $index) {
            @if (r.kind === 'section') {
              @if (r.depth > 0) {
                <li class="section" [style.margin-left.px]="(r.depth - 1) * indent">
                  <span class="step">{{ r.step }}</span>
                  <a [routerLink]="['/collections', r.collection.id]">{{ r.collection.name }}</a>
                  @if (!r.collection.isOrdered) { <span class="any">any order</span> }
                  @if (r.note) { <div class="note">{{ r.note }}</div> }
                </li>
              }
            } @else {
              <li class="book" [class.finished]="r.book.isFinished" [style.margin-left.px]="(r.depth - 1) * indent">
                <span class="step">{{ r.step }}</span>
                <app-cover [bookId]="r.book.id" [hasCover]="r.book.hasCover" [size]="44" />
                <div class="grow">
                  <a class="title" [routerLink]="['/books', r.book.id]">{{ r.book.title }}</a>
                  @if (!r.book.owned) { <span class="chip-unowned">not owned</span> }
                  <div class="muted small ellipsis">
                    {{ r.book.authors.join(', ') }}
                    @if (r.book.seriesName) { · {{ seriesLabel(r.book.seriesName, r.book.seriesPosition) }} }
                    @if (r.book.durationMinutes) { · {{ formatDuration(r.book.durationMinutes) }} }
                  </div>
                  @if (r.note) { <div class="note">{{ r.note }}</div> }
                </div>
                @if (r.book.isFinished) {
                  <mat-icon class="done" matTooltip="Finished">check_circle</mat-icon>
                } @else if (r.book.percentComplete) {
                  <span class="muted small">{{ r.book.percentComplete }}%</span>
                }
              </li>
            }
          } @empty {
            <div class="empty"><mat-icon>list</mat-icon><p>Nothing here yet.</p></div>
          }
        </ol>
      </div>
    } @else {
      <mat-progress-bar mode="indeterminate" />
    }
  `,
  styles: `
    .stats { display: grid; grid-template-columns: auto auto 1fr; align-items: center; gap: 16px; margin-bottom: 24px; }
    .rows { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
    .section { display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px; margin-top: 16px; padding: 4px 0;
      font: var(--mat-sys-title-medium); border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .section a { color: var(--mat-sys-on-surface); text-decoration: none; }
    .section .note { flex-basis: 100%; }
    .book { display: flex; align-items: center; gap: 12px; padding: 6px 8px; border-radius: 10px; }
    .book:hover { background: var(--mat-sys-surface-container); }
    .book.finished .title { color: var(--mat-sys-on-surface-variant); }
    .step { min-width: 40px; font: var(--mat-sys-label-large); color: var(--mat-sys-primary); font-variant-numeric: tabular-nums; }
    .title { font: var(--mat-sys-title-small); color: var(--mat-sys-on-surface); text-decoration: none; margin-right: 8px; }
    .any { font: var(--mat-sys-label-small); color: var(--mat-sys-tertiary); border: 1px solid var(--mat-sys-tertiary); border-radius: 4px; padding: 1px 6px; }
    .note { font: var(--mat-sys-body-small); color: var(--mat-sys-tertiary); white-space: pre-line; }
    .small { font: var(--mat-sys-body-small); }
    .done { color: var(--mat-sys-primary); }
    @media print {
      .page-header a, .page-header button { display: none; }
      .book:hover { background: none; }
    }
  `,
})
export class ReadingOrderPage {
  id = input.required<string>();
  protected api = inject(Api);
  protected order = signal<ReadingOrder | null>(null);
  protected indent = 24;
  protected formatDuration = formatDuration;
  protected seriesLabel = seriesLabel;

  protected totalLength = computed(() => {
    const o = this.order();
    if (!o) return '';
    const seen = new Set<string>();
    let m = 0;
    for (const r of o.rows) if (r.kind === 'book' && !seen.has(r.book.id)) (seen.add(r.book.id), (m += r.book.durationMinutes ?? 0));
    return formatDuration(m);
  });

  constructor() {
    effect(() => {
      const id = this.id();
      this.order.set(null);
      this.api.readingOrder(id).then((o) => this.order.set(o));
    });
  }

  print() {
    window.print();
  }
}
