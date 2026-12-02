import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import type { Book, BookPatchBody } from '@librarium/shared';
import { Api, errorMessage } from '../../core/api';
import { CollectionsStore } from '../../core/collections-store';
import { formatDuration, seriesLabel } from '../../core/format';
import { Cover } from '../../shared/cover';
import { StarRating } from '../../shared/star-rating';


@Component({
  selector: 'app-book-detail',
  imports: [
    FormsModule, DatePipe, RouterLink, MatButtonModule, MatChipsModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatMenuModule, MatProgressBarModule, Cover, StarRating,
  ],
  template: `
    @if (book(); as b) {
      <div class="page">
        <div class="layout">
          <div class="side">
            <app-cover [bookId]="b.id" [hasCover]="b.hasCover" [size]="240" [alt]="b.title" />
            @if (b.isFinished) {
              <div class="status done"><mat-icon>check_circle</mat-icon> Finished</div>
            } @else if (b.percentComplete) {
              <div class="status">
                <mat-progress-bar mode="determinate" [value]="b.percentComplete" />
                <span class="muted">{{ b.percentComplete }}% listened</span>
              </div>
            }
            <app-star-rating [value]="b.rating" (changed)="save({ rating: $event })" style="--star-size: 30px" />
          </div>

          <div class="main">
            <h1>{{ b.title }}</h1>
            @if (b.subtitle) { <h2 class="muted">{{ b.subtitle }}</h2> }
            @if (!b.owned) { <span class="chip-unowned">not in your Audible library</span> }

            <dl class="meta">
              <dt>Author</dt><dd>{{ b.authors.join(', ') || '—' }}</dd>
              <dt>Narrator</dt><dd>{{ b.narrators.join(', ') || '—' }}</dd>
              @if (b.seriesName) {
                <dt>Series</dt>
                <dd><a [routerLink]="['/library']" (click)="filterSeries(b.seriesName)">{{ seriesLabel(b.seriesName, b.seriesPosition) }}</a></dd>
              }
              <dt>Length</dt><dd>{{ formatDuration(b.durationMinutes) || '—' }}</dd>
              @if (b.releaseDate) { <dt>Released</dt><dd>{{ b.releaseDate | date: 'mediumDate' : 'UTC' }}</dd> }
              @if (b.purchaseDate) { <dt>Purchased</dt><dd>{{ b.purchaseDate | date: 'mediumDate' }}</dd> }
              @if (b.isbns.length) { <dt>ISBN</dt><dd>{{ b.isbns.join(', ') }}</dd> }
              <dt>ASIN</dt><dd><a [href]="'https://www.audible.com/pd/' + b.asin" target="_blank" rel="noopener">{{ b.asin }}</a></dd>
            </dl>

            <section>
              <h3>Tags</h3>
              <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
                <mat-chip-grid #grid>
                  @for (t of b.tags; track t) {
                    <mat-chip-row (removed)="removeTag(t)">{{ t }} <button matChipRemove><mat-icon>cancel</mat-icon></button></mat-chip-row>
                  }
                  <input placeholder="Add tag…" [matChipInputFor]="grid" [matChipInputSeparatorKeyCodes]="separators" (matChipInputTokenEnd)="addTag($event)" />
                </mat-chip-grid>
              </mat-form-field>
            </section>

            <section>
              <h3 class="row">Notes <span class="muted save-state">{{ saveState() }}</span></h3>
              <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
                <textarea matInput rows="8" [ngModel]="notes()" (ngModelChange)="onNotes($event)" placeholder="Your thoughts, context, reading-order remarks…"></textarea>
              </mat-form-field>
            </section>

            <section>
              <h3 class="row">
                Collections
                <button mat-icon-button [matMenuTriggerFor]="addMenu" aria-label="Add to collection"><mat-icon>playlist_add</mat-icon></button>
              </h3>
              <mat-menu #addMenu="matMenu">
                @for (c of store.flat(); track c.id) {
                  <button mat-menu-item (click)="addTo(c.id)" [style.padding-left.px]="16 + c.depth * 16">{{ c.name }}</button>
                } @empty {
                  <div class="muted pad">Create a collection first.</div>
                }
              </mat-menu>
              <mat-chip-set>
                @for (c of b.collections; track c.entryId) {
                  <mat-chip [routerLink]="['/collections', c.collectionId]" class="link-chip">{{ c.name }}</mat-chip>
                } @empty {
                  <span class="muted">Not in any collection.</span>
                }
              </mat-chip-set>
            </section>

            @if (b.summary) {
              <section>
                <h3>Summary</h3>
                <div class="summary" [innerHTML]="b.summary"></div>
              </section>
            }
          </div>
        </div>
      </div>
    } @else {
      <mat-progress-bar mode="indeterminate" />
    }
  `,
  styles: `
    .layout { display: grid; grid-template-columns: 240px 1fr; gap: 32px; }
    .side { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
    .status { width: 240px; display: grid; gap: 4px; }
    .status.done { display: flex; align-items: center; gap: 6px; color: var(--mat-sys-primary); }
    h1 { font: var(--mat-sys-headline-medium); margin: 0 0 4px; }
    h2 { font: var(--mat-sys-title-medium); margin: 0 0 8px; }
    h3 { font: var(--mat-sys-title-small); text-transform: uppercase; letter-spacing: .06em; color: var(--mat-sys-on-surface-variant); margin: 24px 0 8px; }
    .meta { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 16px 0 0; }
    .meta dt { color: var(--mat-sys-on-surface-variant); }
    .meta dd { margin: 0; }
    .full { width: 100%; }
    .save-state { font: var(--mat-sys-label-small); text-transform: none; letter-spacing: 0; }
    .summary { line-height: 1.5; color: var(--mat-sys-on-surface-variant); }
    .link-chip { cursor: pointer; }
    .pad { padding: 8px 16px; }
    @media (max-width: 800px) { .layout { grid-template-columns: 1fr; } }
  `,
})
export class BookDetailPage implements OnDestroy {
  id = input.required<string>();

  private api = inject(Api);
  private snack = inject(MatSnackBar);
  protected store = inject(CollectionsStore);

  protected book = signal<Book | null>(null);
  protected notes = signal('');
  protected saveState = signal('');
  protected separators = [ENTER, COMMA];
  protected formatDuration = formatDuration;
  protected seriesLabel = seriesLabel;
  private notesTimer?: ReturnType<typeof setTimeout>;
  private pendingNotes: string | null = null;

  constructor() {
    effect(() => {
      const id = this.id();
      this.book.set(null);
      this.api.book(id).then((b) => {
        this.book.set(b);
        this.notes.set(b.notes);
      });
    });
  }

  ngOnDestroy() {
    if (this.pendingNotes !== null) this.flushNotes(); // don't lose a pending autosave
  }

  async save(patch: BookPatchBody) {
    const b = this.book();
    if (!b) return;
    try {
      const updated = await this.api.patchBook(b.id, patch);
      this.book.set({ ...updated, notes: this.book()!.notes });
    } catch (e) {
      this.snack.open(errorMessage(e), 'OK');
    }
  }

  onNotes(v: string) {
    this.notes.set(v);
    this.pendingNotes = v;
    this.saveState.set('editing…');
    clearTimeout(this.notesTimer);
    this.notesTimer = setTimeout(() => this.flushNotes(), 800);
  }

  private async flushNotes() {
    const b = this.book();
    const v = this.pendingNotes;
    if (!b || v === null) return;
    this.pendingNotes = null;
    clearTimeout(this.notesTimer);
    this.saveState.set('saving…');
    try {
      await this.api.patchBook(b.id, { notes: v });
      this.saveState.set(this.pendingNotes === null ? 'saved' : 'editing…');
    } catch (e) {
      this.saveState.set('save failed');
      this.snack.open(errorMessage(e), 'OK');
    }
  }

  addTag(e: MatChipInputEvent) {
    const t = e.value.trim();
    e.chipInput.clear();
    const b = this.book();
    if (!t || !b || b.tags.includes(t)) return;
    this.save({ tags: [...b.tags, t] });
  }

  removeTag(t: string) {
    const b = this.book();
    if (b) this.save({ tags: b.tags.filter((x) => x !== t) });
  }

  async addTo(collectionId: string) {
    const b = this.book();
    if (!b) return;
    try {
      await this.api.addEntry(collectionId, { bookId: b.id });
      this.book.set({ ...(await this.api.book(b.id)), notes: this.notes() });
      await this.store.refresh();
      this.snack.open('Added to collection', undefined, { duration: 2000 });
    } catch (e) {
      this.snack.open(errorMessage(e), 'OK');
    }
  }

  filterSeries(series: string) {
    try {
      const f = JSON.parse(localStorage.getItem('librarium.libraryFilters') ?? '{}');
      localStorage.setItem('librarium.libraryFilters', JSON.stringify({ ...f, series, sort: 'series' }));
    } catch {
      /* ignore */
    }
  }
}
