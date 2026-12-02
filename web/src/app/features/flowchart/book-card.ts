import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import type { Book, BookSummary } from '@librarium/shared';
import { formatDuration, seriesLabel } from '../../core/format';
import { Cover } from '../../shared/cover';
import { StarRating } from '../../shared/star-rating';

/** Compact metadata card shown when a flowchart book node is clicked. */
@Component({
  selector: 'app-book-card',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, Cover, StarRating],
  template: `
    @let b = summary();
    <div class="head">
      <app-cover [bookId]="b.id" [hasCover]="b.hasCover" [size]="72" />
      <div class="grow">
        <div class="step">{{ step() }}</div>
        <div class="title">{{ b.title }}</div>
        @if (b.subtitle) { <div class="muted small">{{ b.subtitle }}</div> }
      </div>
      <button mat-icon-button class="close" (click)="closed.emit()" aria-label="Close"><mat-icon>close</mat-icon></button>
    </div>
    <dl>
      <dt>Author</dt><dd>{{ b.authors.join(', ') || '—' }}</dd>
      <dt>Narrator</dt><dd>{{ b.narrators.join(', ') || '—' }}</dd>
      @if (b.seriesName) { <dt>Series</dt><dd>{{ seriesLabel(b.seriesName, b.seriesPosition) }}</dd> }
      @if (b.durationMinutes) { <dt>Length</dt><dd>{{ formatDuration(b.durationMinutes) }}</dd> }
    </dl>
    <div class="row status">
      @if (b.isFinished) {
        <mat-icon class="done">check_circle</mat-icon> <span>Finished</span>
      } @else if (b.percentComplete) {
        <mat-progress-bar mode="determinate" [value]="b.percentComplete" /> <span class="muted small">{{ b.percentComplete }}%</span>
      }
      @if (!b.owned) { <span class="chip-unowned">not owned</span> }
      <span class="grow"></span>
      <app-star-rating [value]="b.rating" [readonly]="true" style="--star-size: 16px" />
    </div>
    @if (entryNote()) { <p class="entry-note">{{ entryNote() }}</p> }
    @if (detail()?.notes; as notes) {
      <p class="notes">{{ notes.length > 220 ? notes.slice(0, 220) + '…' : notes }}</p>
    }
    <div class="actions">
      <a mat-button [routerLink]="['/books', b.id]">Open details <mat-icon iconPositionEnd>arrow_forward</mat-icon></a>
    </div>
  `,
  styles: `
    :host { display: block; width: 300px; max-width: calc(100vw - 32px); padding: 12px; border-radius: 16px; box-sizing: border-box;
      background: var(--mat-sys-surface-container-high); box-shadow: var(--mat-sys-level3); border: 1px solid var(--mat-sys-outline-variant); }
    .head { display: flex; gap: 12px; align-items: flex-start; }
    .step { font: var(--mat-sys-label-medium); color: var(--mat-sys-primary); }
    .title { font: var(--mat-sys-title-small); }
    .close { margin: -8px -8px 0 0; }
    .small { font: var(--mat-sys-body-small); }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin: 10px 0 6px; font: var(--mat-sys-body-small); }
    dt { color: var(--mat-sys-on-surface-variant); }
    dd { margin: 0; }
    .status { min-height: 24px; }
    .status mat-progress-bar { width: 90px; }
    .done { color: var(--mat-sys-primary); }
    .entry-note { color: var(--mat-sys-tertiary); font: var(--mat-sys-body-small); margin: 8px 0 0; white-space: pre-line; }
    .notes { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); margin: 8px 0 0; white-space: pre-line;
      border-left: 2px solid var(--mat-sys-outline-variant); padding-left: 8px; }
    .actions { display: flex; justify-content: flex-end; margin-top: 4px; }
  `,
})
export class BookCard {
  summary = input.required<BookSummary>();
  detail = input<Book | null>(null);
  step = input('');
  entryNote = input('');
  closed = output<void>();
  protected formatDuration = formatDuration;
  protected seriesLabel = seriesLabel;
}
