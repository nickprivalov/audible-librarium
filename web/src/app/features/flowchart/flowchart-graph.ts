import type { ElementDefinition } from 'cytoscape';
import type { BookSummary, ReadingTreeNode } from '@librarium/shared';

export type CollectionNode = Extract<ReadingTreeNode, { kind: 'collection' }>;

/** Data carried by a book node (read back on tap). */
export interface BookNodeData {
  id: string;
  kind: 'book';
  parent?: string;
  entryId: string;
  bookId: string;
  label: string;
  step: string;
  cover?: string;
  owned: boolean;
  finished: boolean;
  note: string;
  book: BookSummary;
}

interface Ends {
  entries: string[];
  exits: string[];
}

/**
 * Reading tree → Cytoscape elements.
 * - Book entry → node `b:<entryId>` (same book may appear in several collections).
 * - Collection → compound node `c:<collectionId>` (a box around its children).
 * - Ordered: consecutive children chained by edges (exits of i → entries of i+1).
 * - Unordered: children are parallel; their entries/exits fan in/out together.
 * - Edges only connect leaf nodes (dagre can't route edges to compounds). Where many-to-many,
 *   a small junction node keeps the edge count linear.
 * - Empty collection gets an "(empty)" placeholder leaf so it stays in the flow.
 */
export function buildElements(tree: CollectionNode, coverUrl: (bookId: string) => string): ElementDefinition[] {
  const els: ElementDefinition[] = [];
  let edgeN = 0;
  let junctionN = 0;

  const edge = (source: string, target: string) =>
    els.push({ group: 'edges', data: { id: `e${edgeN++}`, source, target, toJunction: target.startsWith('j:') } });

  const connect = (from: string[], to: string[], parent: string) => {
    if (!from.length || !to.length) return;
    if (from.length > 1 && to.length > 1) {
      const j = `j:${junctionN++}`;
      els.push({ group: 'nodes', data: { id: j, kind: 'junction', parent } });
      from.forEach((f) => edge(f, j));
      to.forEach((t) => edge(j, t));
    } else {
      for (const f of from) for (const t of to) edge(f, t);
    }
  };

  const countBooks = (n: CollectionNode): number =>
    n.children.reduce((s, c) => s + (c.kind === 'book' ? 1 : countBooks(c)), 0);

  const visit = (node: ReadingTreeNode, parent: string | undefined, step: string | null, depth: number): Ends => {
    if (node.kind === 'book') {
      const b = node.book;
      const id = `b:${node.entryId}`;
      const data: BookNodeData = {
        id,
        kind: 'book',
        parent,
        entryId: node.entryId,
        bookId: b.id,
        label: `${b.isFinished ? '✓ ' : ''}${step ? `${step} · ` : ''}${b.title}`,
        step: step ?? '',
        ...(b.hasCover ? { cover: coverUrl(b.id) } : {}),
        owned: b.owned,
        finished: b.isFinished,
        note: node.note,
        book: b,
      };
      els.push({ group: 'nodes', data });
      return { entries: [id], exits: [id] };
    }

    const c = node.collection;
    const id = `c:${c.id}`;
    const mode = c.isOrdered ? '' : ' (any order)';
    const name = `${step ? `${step}. ` : ''}${c.name}`;
    const books = countBooks(node);
    els.push({
      group: 'nodes',
      data: {
        id,
        kind: 'collection',
        parent,
        collectionId: c.id,
        ordered: c.isOrdered,
        depth,
        label: `${name}${mode}`,
        collapsedLabel: `${name}\n${books} book${books === 1 ? '' : 's'}${mode}`,
        bookCount: books,
        note: node.note,
      },
    });

    const kids = node.children.map((child, i) => {
      const own = c.isOrdered ? String(i + 1) : '*';
      return visit(child, id, step ? `${step}.${own}` : own, depth + 1);
    });

    if (!kids.length) {
      const empty = `x:${c.id}`;
      els.push({ group: 'nodes', data: { id: empty, kind: 'empty', parent: id } });
      return { entries: [empty], exits: [empty] };
    }
    if (c.isOrdered) {
      for (let i = 0; i < kids.length - 1; i++) connect(kids[i].exits, kids[i + 1].entries, id);
      return { entries: kids[0].entries, exits: kids[kids.length - 1].exits };
    }
    return { entries: kids.flatMap((k) => k.entries), exits: kids.flatMap((k) => k.exits) };
  };

  visit(tree, undefined, null, 0);
  return els;
}
