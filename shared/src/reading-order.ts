// Pure reading-order helpers (no zod import, safe for the browser demo bundle).
import type { BookSummary, ReadingOrder, ReadingRow, ReadingTreeNode } from './index';

export type CollectionTree = Extract<ReadingTreeNode, { kind: 'collection' }>;

/**
 * Depth-first flatten. Step labels are hierarchical: ordered children "1", "2", "2.1";
 * unordered children share the parent's prefix with "*" (e.g. "3.*") = any order.
 */
export function flatten(tree: CollectionTree): ReadingRow[] {
  const rows: ReadingRow[] = [];
  let seq = 0;
  const walk = (node: CollectionTree, depth: number, step: string | null) => {
    rows.push({ kind: 'section', depth, step, collection: node.collection, note: node.note });
    node.children.forEach((child, i) => {
      const own = node.collection.isOrdered ? String(i + 1) : '*';
      const childStep = step ? `${step}.${own}` : own;
      if (child.kind === 'book') {
        rows.push({ kind: 'book', depth: depth + 1, step: childStep, seq: ++seq, book: child.book, note: child.note });
      } else {
        walk(child, depth + 1, childStep);
      }
    });
  };
  walk(tree, 0, null);
  return rows;
}

export function toReadingOrder(tree: CollectionTree): ReadingOrder {
  const rows = flatten(tree);
  const bookRows = rows.filter((r): r is Extract<ReadingRow, { kind: 'book' }> => r.kind === 'book');
  return { tree, rows, totalBooks: bookRows.length, finishedBooks: bookRows.filter((r) => r.book.isFinished).length };
}

const fmtDuration = (m: number | null) => (m == null ? '' : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`);

function bookLine(b: BookSummary): string {
  const parts = [`**${b.title}**`];
  if (b.subtitle) parts[0] += ` — _${b.subtitle}_`;
  if (b.authors.length) parts.push(b.authors.join(', '));
  if (b.seriesName) parts.push(`${b.seriesName}${b.seriesPosition ? ` #${b.seriesPosition}` : ''}`);
  if (b.durationMinutes != null) parts.push(fmtDuration(b.durationMinutes));
  if (!b.owned) parts.push('_not owned_');
  return parts.join(' · ');
}

const quote = (note: string, indent: string) =>
  note.trim() ? note.trim().split('\n').map((l) => `${indent}> ${l}`).join('\n') + '\n' : '';

export function toMarkdown(order: ReadingOrder): string {
  let md = '';
  for (const r of order.rows) {
    if (r.kind === 'section') {
      const level = '#'.repeat(Math.min(r.depth + 1, 6));
      const mode = r.collection.isOrdered ? '' : ' _(any order)_';
      md += `${md ? '\n' : ''}${level} ${r.step ? `${r.step}. ` : ''}${r.collection.name}${mode}\n\n`;
      if (r.depth === 0) md += `_${order.totalBooks} books · ${order.finishedBooks} finished_\n\n`;
      if (r.collection.description.trim()) md += `${r.collection.description.trim()}\n\n`;
      md += quote(r.note, '');
    } else {
      md += `- [${r.book.isFinished ? 'x' : ' '}] \`${r.step}\` ${bookLine(r.book)}\n${quote(r.note, '  ')}`;
    }
  }
  return md;
}

export function markdownFilename(order: ReadingOrder): string {
  return `${order.tree.collection.name.replace(/[^\w\- ]+/g, '').trim() || 'reading-order'}.md`;
}
