import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import type { BookSummary, CatalogItem } from '@librarium/shared';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../../core/api';
import { formatDuration, seriesLabel } from '../../core/format';
import { Cover } from '../../shared/cover';

export interface AddBookData {
  collectionId: string;
  /** Book ids already in the collection. */
  existing: string[];
}

const ASIN_RE = /^[A-Z0-9]{10}$/i;

/** Adds books to a collection; stays open for multiple adds. Resolves true if anything was added. */
@Component({
  selector: 'app-add-book-dialog',
  imports: [
    FormsModule, MatDialogModule, MatTabsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule,
    MatProgressBarModule, Cover,
  ],
  template: `
    <h2 mat-dialog-title>Add books</h2>
    <div mat-dialog-content class="content">
      <mat-tab-group mat-stretch-tabs="false" animationDuration="0">
        <mat-tab label="Your library">
          <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
            <mat-icon matPrefix>search</mat-icon>
            <mat-label>Title, author, series…</mat-label>
            <input matInput [(ngModel)]="libQ" (ngModelChange)="searchLibrary()" cdkFocusInitial />
          </mat-form-field>
          <div class="list">
            @for (b of libResults(); track b.id) {
              <div class="item">
                <app-cover [bookId]="b.id" [hasCover]="b.hasCover" [size]="40" />
                <div class="grow">
                  <div class="ellipsis">{{ b.title }} @if (!b.owned) { <span class="chip-unowned">not owned</span> }</div>
                  <div class="muted small ellipsis">{{ b.authors.join(', ') }} · {{ seriesLabel(b.seriesName, b.seriesPosition) }}</div>
                </div>
                @if (added().has(b.id)) {
                  <mat-icon class="ok">check</mat-icon>
                } @else {
                  <button mat-stroked-button (click)="add(b.id)">Add</button>
                }
              </div>
            } @empty {
              <p class="muted">{{ libQ ? 'No matches.' : 'Type to search your library.' }}</p>
            }
          </div>
        </mat-tab>

        <mat-tab label="Audible catalog">
          <p class="muted small">For books you don't own yet. Search by keywords, or paste an ASIN.</p>
          <form class="row" (ngSubmit)="searchCatalog()">
            <mat-form-field appearance="outline" class="grow" subscriptSizing="dynamic">
              <mat-label>Keywords or ASIN</mat-label>
              <input matInput name="catQ" [(ngModel)]="catQ" />
            </mat-form-field>
            <button mat-flat-button type="submit" [disabled]="!catQ.trim() || busy()">Search</button>
          </form>
          @if (busy()) { <mat-progress-bar mode="indeterminate" /> }
          @if (error()) { <p class="error">{{ error() }}</p> }
          <div class="list">
            @for (c of catResults(); track c.asin) {
              <div class="item">
                @if (c.coverUrl) { <img class="thumb" [src]="c.coverUrl" alt="" loading="lazy" referrerpolicy="no-referrer" /> }
                @else { <div class="thumb"></div> }
                <div class="grow">
                  <div class="ellipsis">{{ c.title }}</div>
                  <div class="muted small ellipsis">
                    {{ c.authors.join(', ') }} · {{ seriesLabel(c.seriesName, c.seriesPosition) }} · {{ formatDuration(c.durationMinutes) }} · {{ c.asin }}
                  </div>
                </div>
                @if (c.bookId && added().has(c.bookId)) {
                  <mat-icon class="ok">check</mat-icon>
                } @else {
                  <button mat-stroked-button (click)="addCatalog(c)">{{ c.bookId ? 'Add' : 'Add placeholder' }}</button>
                }
              </div>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-flat-button [mat-dialog-close]="added().size > 0">Done</button>
    </div>
  `,
  styles: `
    .content { width: min(640px, 86vw); min-height: 420px; }
    .full { width: 100%; margin-top: 12px; }
    .list { display: grid; gap: 4px; margin-top: 12px; }
    .item { display: flex; align-items: center; gap: 12px; padding: 6px 4px; border-radius: 8px; }
    .item:hover { background: var(--mat-sys-surface-container-high); }
    .thumb { width: 40px; height: 40px; border-radius: 6px; object-fit: cover; background: var(--mat-sys-surface-container-highest); flex: none; }
    .small { font: var(--mat-sys-body-small); }
    .ok { color: var(--mat-sys-primary); }
    .error { color: var(--mat-sys-error); }
    form.row { margin-top: 4px; }
  `,
})
export class AddBookDialog {
  private api = inject(Api);
  private data = inject<AddBookData>(MAT_DIALOG_DATA);

  protected formatDuration = formatDuration;
  protected seriesLabel = seriesLabel;
  protected libQ = '';
  protected catQ = '';
  protected libResults = signal<BookSummary[]>([]);
  protected catResults = signal<CatalogItem[]>([]);
  protected added = signal(new Set<string>(this.data.existing));
  protected busy = signal(false);
  protected error = signal('');
  private timer?: ReturnType<typeof setTimeout>;
  private addedAny = false;

  searchLibrary() {
    clearTimeout(this.timer);
    const q = this.libQ.trim();
    if (!q) return this.libResults.set([]);
    this.timer = setTimeout(async () => this.libResults.set((await this.api.books({ q, sort: 'series' })).slice(0, 50)), 200);
  }

  async searchCatalog() {
    const q = this.catQ.trim();
    this.busy.set(true);
    this.error.set('');
    try {
      this.catResults.set(ASIN_RE.test(q) ? [await this.api.catalogLookup(q.toUpperCase())] : await this.api.catalogSearch(q));
    } catch (e) {
      this.error.set(errorMessage(e));
      this.catResults.set([]);
    } finally {
      this.busy.set(false);
    }
  }

  async add(bookId: string) {
    try {
      await this.api.addEntry(this.data.collectionId, { bookId });
      this.added.update((s) => new Set(s).add(bookId));
      this.addedAny = true;
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  async addCatalog(c: CatalogItem) {
    try {
      const bookId = c.bookId ?? (await this.api.addPlaceholder(c.asin)).id;
      this.catResults.update((list) => list.map((x) => (x.asin === c.asin ? { ...x, bookId } : x)));
      await this.add(bookId);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  static open(dialog: MatDialog, data: AddBookData) {
    return firstValueFrom(dialog.open(AddBookDialog, { data, maxWidth: '95vw' }).afterClosed()) as Promise<boolean | undefined>;
  }
}
