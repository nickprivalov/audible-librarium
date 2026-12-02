import { Injectable, inject, signal } from '@angular/core';
import type { CollectionTreeNode } from '@librarium/shared';
import { Api } from './api';

export interface FlatCollection {
  id: string;
  name: string;
  depth: number;
  path: string;
}

/** Shared collection tree (sidebar + pickers). Call refresh() after mutations. */
@Injectable({ providedIn: 'root' })
export class CollectionsStore {
  private api = inject(Api);
  readonly tree = signal<CollectionTreeNode[]>([]);

  async refresh() {
    this.tree.set(await this.api.tree());
  }

  flat(): FlatCollection[] {
    const out: FlatCollection[] = [];
    const walk = (nodes: CollectionTreeNode[], depth: number, prefix: string) => {
      for (const n of nodes) {
        const path = prefix ? `${prefix} › ${n.name}` : n.name;
        out.push({ id: n.id, name: n.name, depth, path });
        walk(n.children, depth + 1, path);
      }
    };
    walk(this.tree(), 0, '');
    return out;
  }
}
