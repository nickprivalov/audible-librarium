import { Component, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import type { Book } from '@librarium/shared';
import cytoscape, { type Core, type NodeSingular } from 'cytoscape';
import dagre from 'cytoscape-dagre';
import expandCollapse from 'cytoscape-expand-collapse';
import { Api, coverUrl, errorMessage } from '../../core/api';
import { BookCard } from './book-card';
import { buildElements, type BookNodeData } from './flowchart-graph';
import { flowStyles, themeColors } from './flowchart.styles';

let registered = false;
function register() {
  if (registered) return;
  cytoscape.use(dagre);
  cytoscape.use(expandCollapse);
  registered = true;
}

type Direction = 'TB' | 'LR';
const CARD_W = 300;

@Component({
  selector: 'app-flowchart',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule, BookCard],
  template: `
    <div class="bar">
      <a mat-icon-button [routerLink]="['/collections', id()]" matTooltip="Back to collection"><mat-icon>arrow_back</mat-icon></a>
      <h1 class="ellipsis">{{ title() }}</h1>
      <span class="spacer"></span>
      <button mat-icon-button matTooltip="Zoom in" (click)="zoom(1.25)"><mat-icon>zoom_in</mat-icon></button>
      <button mat-icon-button matTooltip="Zoom out" (click)="zoom(0.8)"><mat-icon>zoom_out</mat-icon></button>
      <button mat-icon-button matTooltip="Fit to screen" (click)="fit()"><mat-icon>fit_screen</mat-icon></button>
      <button mat-icon-button [matTooltip]="direction() === 'TB' ? 'Lay out left → right' : 'Lay out top → bottom'" (click)="toggleDirection()">
        <mat-icon>{{ direction() === 'TB' ? 'swap_horiz' : 'swap_vert' }}</mat-icon>
      </button>
      <button mat-icon-button matTooltip="Collapse groups" (click)="collapseGroups()"><mat-icon>unfold_less</mat-icon></button>
      <button mat-icon-button matTooltip="Expand all" (click)="expandAll()"><mat-icon>unfold_more</mat-icon></button>
      <a mat-icon-button [routerLink]="['/collections', id(), 'reading-order']" matTooltip="Reading order list"><mat-icon>list</mat-icon></a>
    </div>
    @if (loading()) { <mat-progress-bar mode="indeterminate" /> }
    @if (error()) { <p class="error">{{ error() }}</p> }

    <div class="stage">
      <div #canvas class="canvas" data-testid="flowchart-canvas"></div>
      @if (selected(); as s) {
        <app-book-card class="card" [style.left.px]="s.x" [style.top.px]="s.y"
          [summary]="s.data.book" [detail]="s.detail" [step]="s.data.step" [entryNote]="s.data.note" (closed)="deselect()" />
      }
      <div class="legend muted">
        <span><i class="sw finished"></i> finished</span>
        <span><i class="sw unowned"></i> not owned</span>
        <span><i class="sw any"></i> any order</span>
        <span>double-click a box or use its ⊖ to collapse</span>
      </div>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: calc(100vh - 64px); }
    .bar { display: flex; align-items: center; gap: 4px; padding: 4px 12px; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    h1 { font: var(--mat-sys-title-large); margin: 0 8px; min-width: 0; }
    .spacer { flex: 1; }
    .stage { position: relative; flex: 1; min-height: 0; overflow: hidden; }
    .canvas { position: absolute; inset: 0; }
    .card { position: absolute; z-index: 5; }
    .error { color: var(--mat-sys-error); padding: 0 16px; }
    .legend { position: absolute; left: 12px; bottom: 8px; display: flex; flex-wrap: wrap; gap: 14px; font: var(--mat-sys-label-small); pointer-events: none; }
    .sw { display: inline-block; width: 12px; height: 12px; border-radius: 3px; vertical-align: -2px; margin-right: 4px; border: 2px solid; }
    .sw.finished { border-color: var(--mat-sys-primary); }
    .sw.unowned { border-color: var(--mat-sys-tertiary); border-style: dashed; }
    .sw.any { border-color: var(--mat-sys-tertiary); border-style: dashed; border-width: 1px; background: var(--mat-sys-surface-container-high); }
  `,
})
export class FlowchartPage {
  id = input.required<string>();

  private api = inject(Api);
  private canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');

  protected title = signal('');
  protected loading = signal(true);
  protected error = signal('');
  protected direction = signal<Direction>('TB');
  protected selected = signal<{ node: NodeSingular; data: BookNodeData; detail: Book | null; x: number; y: number } | null>(null);

  private cy?: Core;
  private ec?: { collapseRecursively(n: unknown): void; expandAll(): void; collapse(n: unknown): void; expand(n: unknown): void; isExpandable(n: unknown): boolean };

  constructor() {
    register();
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
    inject(DestroyRef).onDestroy(() => this.cy?.destroy());
  }

  private layoutOptions() {
    return {
      name: 'dagre',
      rankDir: this.direction(),
      nodeSep: 28,
      rankSep: 56,
      edgeSep: 12,
      padding: 32,
      nodeDimensionsIncludeLabels: true,
      animate: false,
      fit: true,
    };
  }

  private async load(id: string) {
    // Wide screens read better left → right; tall/narrow ones top → bottom.
    const el = this.canvas().nativeElement;
    this.direction.set(el.clientWidth >= el.clientHeight ? 'LR' : 'TB');
    this.loading.set(true);
    this.error.set('');
    this.deselect();
    try {
      const tree = await this.api.readingTree(id);
      this.title.set(tree.collection.name);
      this.render(buildElements(tree, coverUrl));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  private render(elements: cytoscape.ElementDefinition[]) {
    this.cy?.destroy();
    const cy = cytoscape({
      container: this.canvas().nativeElement,
      elements,
      style: flowStyles(themeColors()),
      layout: this.layoutOptions(),
      minZoom: 0.08,
      maxZoom: 3,
      wheelSensitivity: 0.3,
      boxSelectionEnabled: false,
      autoungrabify: false,
      selectionType: 'single',
    });
    this.cy = cy;
    (window as unknown as { __librariumCy?: Core }).__librariumCy = cy; // e2e hook

    // Compound boxes don't need dragging of their children apart; keep nodes grabbable for tidy-ups.
    this.ec = (cy as unknown as { expandCollapse(o: object): FlowchartPage['ec'] }).expandCollapse({
      layoutBy: this.layoutOptions(),
      fisheye: false,
      animate: false,
      undoable: false,
      cueEnabled: true,
      expandCollapseCuePosition: 'top-left',
      expandCollapseCueSize: 14,
      expandCollapseCueSensitivity: 1.5,
    });

    cy.on('tap', 'node[kind = "book"]', (ev) => this.select(ev.target as NodeSingular));
    cy.on('tap', (ev) => {
      if (ev.target === cy) this.deselect();
    });
    cy.on('dbltap', 'node[kind = "collection"]', (ev) => {
      const n = ev.target as NodeSingular;
      if (!this.ec) return;
      this.ec.isExpandable(n) ? this.ec.expand(n) : this.ec.collapse(n);
    });
    cy.on('viewport position', () => this.reposition());
  }

  private async select(node: NodeSingular) {
    const data = node.data() as BookNodeData;
    const pos = this.cardPosition(node);
    this.selected.set({ node, data, detail: null, ...pos });
    try {
      const detail = await this.api.book(data.bookId);
      const cur = this.selected();
      if (cur?.node === node) this.selected.set({ ...cur, detail });
    } catch {
      /* card still shows summary */
    }
  }

  protected deselect() {
    this.selected.set(null);
    this.cy?.$(':selected').unselect();
  }

  private cardPosition(node: NodeSingular) {
    const host = this.canvas().nativeElement;
    const p = node.renderedPosition();
    const half = (node.renderedOuterWidth() || 84) / 2;
    let x = p.x + half + 12;
    if (x + CARD_W > host.clientWidth - 8) x = Math.max(8, p.x - half - 12 - CARD_W);
    const y = Math.min(Math.max(8, p.y - 80), Math.max(8, host.clientHeight - 340));
    return { x, y };
  }

  private reposition() {
    const s = this.selected();
    if (!s) return;
    if (s.node.removed() || !s.node.visible()) return this.deselect();
    this.selected.set({ ...s, ...this.cardPosition(s.node) });
  }

  protected zoom(factor: number) {
    const cy = this.cy;
    if (!cy) return;
    const el = this.canvas().nativeElement;
    cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: el.clientWidth / 2, y: el.clientHeight / 2 } });
  }

  protected fit() {
    this.cy?.fit(undefined, 32);
  }

  private relayout() {
    this.cy?.layout(this.layoutOptions() as cytoscape.LayoutOptions).run();
  }

  protected toggleDirection() {
    this.direction.update((d) => (d === 'TB' ? 'LR' : 'TB'));
    this.deselect();
    this.relayout();
  }

  protected collapseGroups() {
    if (!this.cy || !this.ec) return;
    this.deselect();
    this.ec.collapseRecursively(this.cy.nodes('[kind = "collection"][depth = 1]'));
    this.relayout();
  }

  protected expandAll() {
    this.deselect();
    this.ec?.expandAll();
    this.relayout();
  }
}
