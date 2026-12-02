import { BreakpointObserver } from '@angular/cdk/layout';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { Auth } from '../core/auth';
import { CollectionsStore } from '../core/collections-store';
import { CollectionDialog, type CollectionDialogData } from '../shared/collection-dialog';
import { Api } from '../core/api';
import { environment } from '../../environments/environment';
import { TextDialog } from '../shared/text-dialog';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet,
    MatSidenavModule, MatToolbarModule, MatIconModule, MatButtonModule, MatListModule, MatTooltipModule,
  ],
  template: `
    <mat-sidenav-container class="container">
      <mat-sidenav [mode]="isMobile() ? 'over' : 'side'" [opened]="!isMobile() || navOpen()" (closedStart)="navOpen.set(false)">
        <div class="brand">
          <mat-icon>auto_stories</mat-icon>
          <span>Librarium</span>
        </div>
        <mat-nav-list>
          <a mat-list-item routerLink="/library" routerLinkActive="active" (click)="closeOnMobile()">
            <mat-icon matListItemIcon>library_books</mat-icon>
            <span matListItemTitle>Library</span>
          </a>
          <a mat-list-item routerLink="/settings" routerLinkActive="active" (click)="closeOnMobile()">
            <mat-icon matListItemIcon>sync</mat-icon>
            <span matListItemTitle>Audible &amp; sync</span>
          </a>
        </mat-nav-list>

        <div class="section-title">
          <span>Collections</span>
          <button mat-icon-button matTooltip="New collection" (click)="newCollection()"><mat-icon>add</mat-icon></button>
        </div>
        <div class="tree">
          @for (node of store.tree(); track node.id) {
            <ng-container [ngTemplateOutlet]="nodeTpl" [ngTemplateOutletContext]="{ $implicit: node, depth: 0 }" />
          } @empty {
            <div class="muted hint">No collections yet.</div>
          }
        </div>
      </mat-sidenav>

      <mat-sidenav-content>
        <mat-toolbar class="toolbar">
          @if (isMobile()) {
            <button mat-icon-button (click)="navOpen.set(true)"><mat-icon>menu</mat-icon></button>
          }
          @if (demo) {
            <span class="demo-chip" matTooltip="Sample data. Your changes are saved only in this browser.">
              <mat-icon>science</mat-icon> Demo · sample data
            </span>
          }
          <span class="grow"></span>
          @if (demo) {
            <button mat-button (click)="resetDemo()" matTooltip="Restore the sample library"><mat-icon>restart_alt</mat-icon> Reset demo</button>
            <a mat-icon-button [href]="repoUrl" target="_blank" rel="noopener" matTooltip="Source on GitHub"><mat-icon>code</mat-icon></a>
          } @else {
            <button mat-icon-button matTooltip="Log out" (click)="logout()"><mat-icon>logout</mat-icon></button>
          }
        </mat-toolbar>
        <router-outlet />
      </mat-sidenav-content>
    </mat-sidenav-container>

    <ng-template #nodeTpl let-node let-depth="depth">
      <div class="node" [style.padding-left.px]="8 + depth * 14">
        @if (node.children.length) {
          <button class="twist" mat-icon-button (click)="toggle(node.id)">
            <mat-icon>{{ isCollapsed(node.id) ? 'chevron_right' : 'expand_more' }}</mat-icon>
          </button>
        } @else {
          <span class="twist-spacer"></span>
        }
        <a class="node-link ellipsis" [routerLink]="['/collections', node.id]" routerLinkActive="active"
           [routerLinkActiveOptions]="{ exact: false }" (click)="closeOnMobile()">
          <mat-icon class="node-icon">{{ node.isOrdered ? 'format_list_numbered' : 'folder' }}</mat-icon>
          <span class="ellipsis">{{ node.name }}</span>
          @if (node.bookCount) { <span class="count">{{ node.bookCount }}</span> }
        </a>
      </div>
      @if (!isCollapsed(node.id)) {
        @for (child of node.children; track child.id) {
          <ng-container [ngTemplateOutlet]="nodeTpl" [ngTemplateOutletContext]="{ $implicit: child, depth: depth + 1 }" />
        }
      }
    </ng-template>
  `,
  styles: `
    :host { display: block; height: 100vh; }
    .container { height: 100%; }
    mat-sidenav { width: 290px; border-right: 1px solid var(--mat-sys-outline-variant); }
    .brand { display: flex; align-items: center; gap: 10px; padding: 18px 16px 8px; font: var(--mat-sys-title-large); color: var(--mat-sys-primary); }
    .section-title { display: flex; align-items: center; justify-content: space-between; padding: 12px 8px 4px 16px;
      font: var(--mat-sys-title-small); color: var(--mat-sys-on-surface-variant); text-transform: uppercase; letter-spacing: .06em; }
    .tree { padding-bottom: 24px; }
    .hint { padding: 4px 16px; }
    .node { display: flex; align-items: center; min-height: 36px; padding-right: 8px; }
    .twist { --mat-icon-button-state-layer-size: 28px; width: 28px; height: 28px; padding: 2px; }
    .twist-spacer { width: 28px; flex: none; }
    .node-link { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; padding: 6px 8px; border-radius: 18px;
      color: var(--mat-sys-on-surface); text-decoration: none; }
    .node-link:hover { background: var(--mat-sys-surface-container-high); }
    .node-link.active { background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); }
    .node-icon { font-size: 18px; width: 18px; height: 18px; flex: none; opacity: .8; }
    .count { margin-left: auto; font: var(--mat-sys-label-small); color: var(--mat-sys-on-surface-variant); }
    .toolbar { position: sticky; top: 0; z-index: 2; background: var(--mat-sys-surface); }
    a.active { background: var(--mat-sys-secondary-container); }
    .demo-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 16px;
      font: var(--mat-sys-label-large); color: var(--mat-sys-on-tertiary-container); background: var(--mat-sys-tertiary-container); }
    .demo-chip mat-icon { font-size: 18px; width: 18px; height: 18px; }
  `,
})
export class Shell implements OnInit {
  protected store = inject(CollectionsStore);
  private auth = inject(Auth);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private api = inject(Api);

  protected isMobile = toSignal(inject(BreakpointObserver).observe('(max-width: 800px)').pipe(map((r) => r.matches)), {
    initialValue: false,
  });
  protected navOpen = signal(false);
  protected demo = environment.demo;
  protected repoUrl = environment.repoUrl;
  private collapsed = signal(new Set<string>());
  protected isCollapsed = (id: string) => this.collapsed().has(id);
  protected hasTree = computed(() => this.store.tree().length > 0);

  ngOnInit() {
    this.store.refresh();
  }

  toggle(id: string) {
    const s = new Set(this.collapsed());
    s.has(id) ? s.delete(id) : s.add(id);
    this.collapsed.set(s);
  }

  closeOnMobile() {
    if (this.isMobile()) this.navOpen.set(false);
  }

  async newCollection() {
    const data: CollectionDialogData = { title: 'New collection' };
    const res = await CollectionDialog.open(this.dialog, data);
    if (!res) return;
    const c = await this.api.createCollection(res);
    await this.store.refresh();
    this.router.navigate(['/collections', c.id]);
  }

  async resetDemo() {
    const ok = await TextDialog.open(this.dialog, {
      title: 'Reset the demo?',
      message: 'Discards your changes and restores the sample library.',
      confirmText: 'Reset',
      danger: true,
    });
    if (ok === undefined) return;
    const { demoBackend } = await import('../demo/demo-backend');
    demoBackend.reset();
    await this.store.refresh();
    await this.router.navigateByUrl('/library');
    location.reload();
  }

  async logout() {
    await this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
