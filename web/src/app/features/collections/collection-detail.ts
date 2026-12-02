import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import type { CollectionDetail, CollectionEntry } from '@librarium/shared';
import { Api, errorMessage } from '../../core/api';
import { CollectionsStore } from '../../core/collections-store';
import { formatDuration, seriesLabel } from '../../core/format';
import { CollectionDialog } from '../../shared/collection-dialog';
import { Cover } from '../../shared/cover';
import { TextDialog } from '../../shared/text-dialog';
import { AddBookDialog } from './add-book-dialog';

@Component({
  selector: 'app-collection-detail',
  imports: [
    RouterLink, CdkDropList, CdkDrag, CdkDragHandle, MatButtonModule, MatIconModule, MatMenuModule, MatProgressBarModule,
    MatSlideToggleModule, MatTooltipModule, Cover,
  ],
  template: `
    @if (col(); as c) {
      <div class="page">
        @if (c.ancestors.length) {
          <nav class="crumbs muted">
            @for (a of c.ancestors; track a.id) {
              <a [routerLink]="['/collections', a.id]">{{ a.name }}</a><mat-icon>chevron_right</mat-icon>
            }
          </nav>
        }
        <div class="page-header">
          <mat-icon class="kind">{{ c.isOrdered ? 'format_list_numbered' : 'folder' }}</mat-icon>
          <h1>{{ c.name }}</h1>
          <button mat-icon-button matTooltip="Edit" (click)="edit()"><mat-icon>edit</mat-icon></button>
          <span class="spacer"></span>
          <a mat-stroked-button [routerLink]="['/collections', c.id, 'reading-order']"><mat-icon>list</mat-icon> Reading order</a>
          <a mat-stroked-button [routerLink]="['/collections', c.id, 'flowchart']"><mat-icon>account_tree</mat-icon> Flowchart</a>
          <button mat-icon-button [matMenuTriggerFor]="more" aria-label="More"><mat-icon>more_vert</mat-icon></button>
          <mat-menu #more="matMenu">
            <button mat-menu-item (click)="remove()"><mat-icon>delete</mat-icon> Delete collection</button>
          </mat-menu>
        </div>
        @if (c.description) { <p class="desc">{{ c.description }}</p> }

        <div class="toolbar">
          <mat-slide-toggle [checked]="c.isOrdered" (change)="setOrdered($event.checked)">Ordered sequence</mat-slide-toggle>
          <span class="spacer"></span>
          <button mat-flat-button (click)="addBooks()"><mat-icon>add</mat-icon> Add books</button>
          <button mat-stroked-button (click)="addSub()"><mat-icon>create_new_folder</mat-icon> Sub-collection</button>
          @if (movable().length) {
            <button mat-stroked-button [matMenuTriggerFor]="moveMenu"><mat-icon>drive_file_move</mat-icon> Move in…</button>
            <mat-menu #moveMenu="matMenu">
              @for (m of movable(); track m.id) {
                <button mat-menu-item (click)="moveIn(m.id)">{{ m.path }}</button>
              }
            </mat-menu>
          }
        </div>

        @if (busy()) { <mat-progress-bar mode="indeterminate" /> }

        <div cdkDropList class="entries" (cdkDropListDropped)="drop($event)" [cdkDropListDisabled]="!c.isOrdered">
          @for (e of c.entries; track e.id; let i = $index) {
            <div class="entry" cdkDrag>
              <mat-icon class="handle" cdkDragHandle [class.hidden]="!c.isOrdered">drag_indicator</mat-icon>
              <span class="idx">{{ c.isOrdered ? i + 1 : '•' }}</span>
              @if (e.book; as b) {
                <app-cover [bookId]="b.id" [hasCover]="b.hasCover" [size]="52" />
                <div class="grow">
                  <a class="title" [routerLink]="['/books', b.id]">{{ b.title }}</a>
                  @if (!b.owned) { <span class="chip-unowned">not owned</span> }
                  @if (b.isFinished) { <mat-icon class="done" matTooltip="Finished">check_circle</mat-icon> }
                  <div class="muted small ellipsis">
                    {{ b.authors.join(', ') }}
                    @if (b.seriesName) { · {{ seriesLabel(b.seriesName, b.seriesPosition) }} }
                    @if (b.durationMinutes) { · {{ formatDuration(b.durationMinutes) }} }
                  </div>
                  @if (e.note) { <div class="note">{{ e.note }}</div> }
                </div>
              } @else if (e.collection; as sub) {
                <div class="folder"><mat-icon>{{ sub.isOrdered ? 'format_list_numbered' : 'folder' }}</mat-icon></div>
                <div class="grow">
                  <a class="title" [routerLink]="['/collections', sub.id]">{{ sub.name }}</a>
                  <div class="muted small">Sub-collection · {{ sub.bookCount }} books · {{ sub.isOrdered ? 'ordered' : 'any order' }}</div>
                  @if (e.note) { <div class="note">{{ e.note }}</div> }
                </div>
              }
              <button mat-icon-button matTooltip="Note" (click)="editNote(e)"><mat-icon>sticky_note_2</mat-icon></button>
              <button mat-icon-button [matTooltip]="e.collection ? 'Detach (keeps it as top-level)' : 'Remove'" (click)="removeEntry(e)">
                <mat-icon>{{ e.collection ? 'link_off' : 'remove_circle_outline' }}</mat-icon>
              </button>
            </div>
          } @empty {
            <div class="empty">
              <mat-icon>inbox</mat-icon>
              <p>Empty. Add books or a sub-collection.</p>
            </div>
          }
        </div>
      </div>
    } @else {
      <mat-progress-bar mode="indeterminate" />
    }
  `,
  styles: `
    .crumbs { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; margin-bottom: 4px; }
    .crumbs mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .crumbs a { color: inherit; }
    .kind { color: var(--mat-sys-primary); }
    .desc { color: var(--mat-sys-on-surface-variant); white-space: pre-line; margin-top: 0; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 8px 0 16px; }
    .spacer { flex: 1; }
    .entries { display: grid; gap: 6px; }
    .entry { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 4px; border-radius: 12px;
      background: var(--mat-sys-surface-container); }
    .handle { cursor: grab; color: var(--mat-sys-on-surface-variant); }
    .handle.hidden { visibility: hidden; }
    .idx { width: 24px; text-align: right; font: var(--mat-sys-title-medium); color: var(--mat-sys-primary); }
    .title { font: var(--mat-sys-title-small); color: var(--mat-sys-on-surface); text-decoration: none; margin-right: 8px; }
    .title:hover { text-decoration: underline; }
    .small { font: var(--mat-sys-body-small); }
    .note { font: var(--mat-sys-body-small); color: var(--mat-sys-tertiary); margin-top: 2px; white-space: pre-line; }
    .done { color: var(--mat-sys-primary); font-size: 18px; width: 18px; height: 18px; vertical-align: middle; }
    .folder { width: 52px; height: 52px; display: grid; place-items: center; border-radius: 6px; background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); flex: none; }
    .cdk-drag-preview { box-shadow: var(--mat-sys-level3); border-radius: 12px; background: var(--mat-sys-surface-container-high); display: flex; align-items: center; gap: 12px; padding: 8px; }
    .cdk-drag-placeholder { opacity: .3; }
    .cdk-drag-animating, .entries.cdk-drop-list-dragging .entry:not(.cdk-drag-placeholder) { transition: transform 200ms ease; }
  `,
})
export class CollectionDetailPage {
  id = input.required<string>();

  private api = inject(Api);
  private store = inject(CollectionsStore);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private router = inject(Router);

  protected col = signal<CollectionDetail | null>(null);
  protected busy = signal(false);
  protected formatDuration = formatDuration;
  protected seriesLabel = seriesLabel;

  /** Top-level collections (other than ancestors / self) that can be moved in as children. */
  protected movable = computed(() => {
    const c = this.col();
    if (!c) return [];
    const blocked = new Set([c.id, ...c.ancestors.map((a) => a.id)]);
    return this.store.tree().filter((n) => !blocked.has(n.id)).map((n) => ({ id: n.id, path: n.name }));
  });

  constructor() {
    effect(() => {
      const id = this.id();
      this.col.set(null);
      this.load(id);
    });
  }

  private async load(id = this.id()) {
    try {
      this.col.set(await this.api.collection(id));
    } catch (e) {
      this.snack.open(errorMessage(e), 'OK');
      this.router.navigateByUrl('/library');
    }
  }

  private async run(fn: () => Promise<unknown>, refreshTree = false) {
    this.busy.set(true);
    try {
      await fn();
      await this.load();
      if (refreshTree) await this.store.refresh();
    } catch (e) {
      this.snack.open(errorMessage(e), 'OK');
      await this.load();
    } finally {
      this.busy.set(false);
    }
  }

  async drop(ev: CdkDragDrop<unknown>) {
    const c = this.col();
    if (!c || ev.previousIndex === ev.currentIndex) return;
    const entries = [...c.entries];
    moveItemInArray(entries, ev.previousIndex, ev.currentIndex);
    this.col.set({ ...c, entries }); // optimistic
    await this.run(() => this.api.reorder(c.id, entries.map((e) => e.id)), true);
  }

  async edit() {
    const c = this.col()!;
    const r = await CollectionDialog.open(this.dialog, { title: 'Edit collection', ...c });
    if (r) await this.run(() => this.api.patchCollection(c.id, r), true);
  }

  async setOrdered(isOrdered: boolean) {
    await this.run(() => this.api.patchCollection(this.id(), { isOrdered }), true);
  }

  async addBooks() {
    const c = this.col()!;
    const existing = c.entries.flatMap((e) => (e.book ? [e.book.id] : []));
    if (await AddBookDialog.open(this.dialog, { collectionId: c.id, existing })) {
      await this.load();
      await this.store.refresh();
    }
  }

  async addSub() {
    const r = await CollectionDialog.open(this.dialog, { title: 'New sub-collection' });
    if (r) await this.run(() => this.api.createCollection({ ...r, parentId: this.id() }), true);
  }

  async moveIn(childId: string) {
    await this.run(() => this.api.addEntry(this.id(), { childCollectionId: childId }), true);
  }

  async editNote(e: CollectionEntry) {
    const note = await TextDialog.open(this.dialog, {
      title: 'Entry note',
      message: 'Shown in the reading order and flowchart, e.g. “optional”, “read after X”.',
      value: e.note,
    });
    if (note !== undefined) await this.run(() => this.api.patchEntry(this.id(), e.id, note));
  }

  async removeEntry(e: CollectionEntry) {
    await this.run(() => this.api.deleteEntry(this.id(), e.id), true);
  }

  async remove() {
    const c = this.col()!;
    const ok = await TextDialog.open(this.dialog, {
      title: `Delete “${c.name}”?`,
      message: 'Deletes this collection and all of its sub-collections. Books stay in your library.',
      confirmText: 'Delete',
      danger: true,
    });
    if (ok === undefined) return;
    await this.api.deleteCollection(c.id);
    await this.store.refresh();
    this.router.navigate(c.ancestors.length ? ['/collections', c.ancestors[c.ancestors.length - 1].id] : ['/library']);
  }
}
