import { Component, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import type { BookSummary } from '@librarium/shared';
import { Api, type BookFilters, type Facets } from '../../core/api';
import { formatDuration, seriesLabel } from '../../core/format';
import { Cover } from '../../shared/cover';
import { StarRating } from '../../shared/star-rating';

const FILTER_KEY = 'librarium.libraryFilters';

@Component({
  selector: 'app-library',
  imports: [
    FormsModule, RouterLink, MatTableModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule,
    MatButtonModule, MatProgressBarModule, MatTooltipModule, Cover, StarRating,
  ],
  template: `
    <div class="page">
      <div class="page-header">
        <h1>Library</h1>
        <span class="muted">{{ books().length }} books</span>
      </div>

      <div class="filters">
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Search title, author, narrator, series, ASIN</mat-label>
          <input matInput [ngModel]="q()" (ngModelChange)="q.set($event)" />
          @if (q()) { <button matSuffix mat-icon-button (click)="q.set('')"><mat-icon>close</mat-icon></button> }
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Series</mat-label>
          <mat-select [ngModel]="filters().series ?? ''" (ngModelChange)="set('series', $event || undefined)">
            <mat-option value="">Any</mat-option>
            @for (s of facets().series; track s) { <mat-option [value]="s">{{ s }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Author</mat-label>
          <mat-select [ngModel]="filters().author ?? ''" (ngModelChange)="set('author', $event || undefined)">
            <mat-option value="">Any</mat-option>
            @for (a of facets().authors; track a) { <mat-option [value]="a">{{ a }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Tag</mat-label>
          <mat-select [ngModel]="filters().tag ?? ''" (ngModelChange)="set('tag', $event || undefined)">
            <mat-option value="">Any</mat-option>
            @for (t of facets().tags; track t) { <mat-option [value]="t">{{ t }}</mat-option> }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Status</mat-label>
          <mat-select [ngModel]="status()" (ngModelChange)="setStatus($event)">
            <mat-option value="">All</mat-option>
            <mat-option value="owned">Owned</mat-option>
            <mat-option value="unowned">Not owned</mat-option>
            <mat-option value="finished">Finished</mat-option>
            <mat-option value="unfinished">Not finished</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Sort</mat-label>
          <mat-select [ngModel]="filters().sort ?? 'title'" (ngModelChange)="set('sort', $event)">
            <mat-option value="title">Title</mat-option>
            <mat-option value="series">Series order</mat-option>
            <mat-option value="author">Author</mat-option>
            <mat-option value="purchased">Recently purchased</mat-option>
            <mat-option value="released">Recently released</mat-option>
          </mat-select>
        </mat-form-field>
      </div>

      @if (loading()) { <mat-progress-bar mode="indeterminate" /> }

      @if (!loading() && !books().length) {
        <div class="empty">
          <mat-icon>library_books</mat-icon>
          @if (hasFilters()) {
            <p>No books match these filters.</p>
          } @else {
            <p>Your library is empty. <a routerLink="/settings">Connect Audible and sync</a>.</p>
          }
        </div>
      } @else {
        <table mat-table [dataSource]="books()" class="books">
          <ng-container matColumnDef="cover">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let b"><app-cover [bookId]="b.id" [hasCover]="b.hasCover" [size]="44" /></td>
          </ng-container>
          <ng-container matColumnDef="title">
            <th mat-header-cell *matHeaderCellDef>Title</th>
            <td mat-cell *matCellDef="let b">
              <div class="title">{{ b.title }} @if (!b.owned) { <span class="chip-unowned">not owned</span> }</div>
              @if (b.subtitle) { <div class="muted sub">{{ b.subtitle }}</div> }
              <div class="muted sub mobile-only">{{ b.authors.join(', ') }}</div>
            </td>
          </ng-container>
          <ng-container matColumnDef="author">
            <th mat-header-cell *matHeaderCellDef>Author</th>
            <td mat-cell *matCellDef="let b">{{ b.authors.join(', ') }}</td>
          </ng-container>
          <ng-container matColumnDef="series">
            <th mat-header-cell *matHeaderCellDef>Series</th>
            <td mat-cell *matCellDef="let b">{{ seriesLabel(b.seriesName, b.seriesPosition) }}</td>
          </ng-container>
          <ng-container matColumnDef="duration">
            <th mat-header-cell *matHeaderCellDef>Length</th>
            <td mat-cell *matCellDef="let b" class="nowrap">{{ formatDuration(b.durationMinutes) }}</td>
          </ng-container>
          <ng-container matColumnDef="progress">
            <th mat-header-cell *matHeaderCellDef>Progress</th>
            <td mat-cell *matCellDef="let b">
              @if (b.isFinished) {
                <mat-icon class="done" matTooltip="Finished">check_circle</mat-icon>
              } @else if (b.percentComplete) {
                <div class="progress" [matTooltip]="b.percentComplete + '%'">
                  <mat-progress-bar mode="determinate" [value]="b.percentComplete" />
                </div>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="rating">
            <th mat-header-cell *matHeaderCellDef>Rating</th>
            <td mat-cell *matCellDef="let b"><app-star-rating [value]="b.rating" [readonly]="true" style="--star-size: 16px" /></td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns; sticky: true"></tr>
          <tr mat-row *matRowDef="let b; columns: columns" (click)="open(b)" class="clickable"></tr>
        </table>
      }
    </div>
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .filters mat-form-field { width: 170px; }
    .filters .search { flex: 1; min-width: 260px; }
    .books { background: transparent; }
    .clickable { cursor: pointer; }
    .clickable:hover { background: var(--mat-sys-surface-container); }
    .title { font: var(--mat-sys-title-small); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .sub { font: var(--mat-sys-body-small); }
    .nowrap { white-space: nowrap; }
    .progress { width: 80px; }
    .done { color: var(--mat-sys-primary); }
    td.mat-mdc-cell { padding-top: 6px; padding-bottom: 6px; }
    .mobile-only { display: none; }
    @media (max-width: 800px) {
      .mat-column-author, .mat-column-series, .mat-column-duration, .mat-column-rating { display: none; }
      .mobile-only { display: block; }
      .filters mat-form-field { width: calc(50% - 4px); }
    }
  `,
})
export class LibraryPage implements OnInit {
  private api = inject(Api);
  private router = inject(Router);

  protected columns = ['cover', 'title', 'author', 'series', 'duration', 'progress', 'rating'];
  protected formatDuration = formatDuration;
  protected seriesLabel = seriesLabel;

  protected books = signal<BookSummary[]>([]);
  protected facets = signal<Facets>({ series: [], authors: [], tags: [] });
  protected loading = signal(true);
  protected q = signal('');
  protected filters = signal<BookFilters>(this.restore());
  protected status = signal(this.statusFrom(this.filters()));

  private debounce?: ReturnType<typeof setTimeout>;

  constructor() {
    // Re-query on any filter change; search box debounced.
    effect(() => {
      const f = { ...this.filters(), q: this.q() || undefined };
      untracked(() => {
        clearTimeout(this.debounce);
        this.debounce = setTimeout(() => this.load(f), f.q ? 250 : 0);
      });
    });
  }

  async ngOnInit() {
    this.facets.set(await this.api.facets());
  }

  private async load(f: BookFilters) {
    this.loading.set(true);
    try {
      this.books.set(await this.api.books(f));
      const { q: _q, ...persist } = f;
      try {
        localStorage.setItem(FILTER_KEY, JSON.stringify(persist));
      } catch {
        /* storage unavailable */
      }
    } finally {
      this.loading.set(false);
    }
  }

  private restore(): BookFilters {
    try {
      return JSON.parse(localStorage.getItem(FILTER_KEY) ?? '{}');
    } catch {
      return {};
    }
  }

  private statusFrom(f: BookFilters) {
    if (f.owned === true) return 'owned';
    if (f.owned === false) return 'unowned';
    if (f.finished === true) return 'finished';
    if (f.finished === false) return 'unfinished';
    return '';
  }

  protected hasFilters = () => !!(this.q() || Object.values(this.filters()).some((v) => v !== undefined && v !== 'title'));

  set<K extends keyof BookFilters>(key: K, value: BookFilters[K]) {
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  setStatus(s: string) {
    this.status.set(s);
    this.filters.update((f) => ({
      ...f,
      owned: s === 'owned' ? true : s === 'unowned' ? false : undefined,
      finished: s === 'finished' ? true : s === 'unfinished' ? false : undefined,
    }));
  }

  open(b: BookSummary) {
    this.router.navigate(['/books', b.id]);
  }
}
