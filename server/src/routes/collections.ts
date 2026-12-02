import { Hono } from 'hono';
import { CollectionCreateBody, CollectionPatchBody, EntryCreateBody, EntryPatchBody, ReorderBody } from '@librarium/shared';
import type { Deps } from '../app';
import { body, uuidParam } from '../lib/http';
import {
  addEntry,
  collectionTree,
  createCollection,
  deleteCollection,
  deleteEntry,
  getCollection,
  patchCollection,
  patchEntry,
  reorder,
} from '../services/collections';
import { readingOrder, readingTree, toMarkdown } from '../services/reading-order';

export function collectionRoutes({ sql }: Deps) {
  const r = new Hono();

  r.get('/tree', async (c) => c.json(await collectionTree(sql)));

  r.post('/', async (c) => c.json(await createCollection(sql, await body(c, CollectionCreateBody)), 201));

  r.get('/:id', async (c) => c.json(await getCollection(sql, uuidParam(c, 'id'))));

  r.patch('/:id', async (c) => c.json(await patchCollection(sql, uuidParam(c, 'id'), await body(c, CollectionPatchBody))));

  r.delete('/:id', async (c) => c.json({ deleted: await deleteCollection(sql, uuidParam(c, 'id')) }));

  r.post('/:id/entries', async (c) => c.json(await addEntry(sql, uuidParam(c, 'id'), await body(c, EntryCreateBody)), 201));

  r.patch('/:id/entries/:entryId', async (c) => {
    const { note } = await body(c, EntryPatchBody);
    return c.json(await patchEntry(sql, uuidParam(c, 'id'), uuidParam(c, 'entryId'), note));
  });

  r.delete('/:id/entries/:entryId', async (c) =>
    c.json(await deleteEntry(sql, uuidParam(c, 'id'), uuidParam(c, 'entryId'))),
  );

  r.put('/:id/order', async (c) => {
    const { entryIds } = await body(c, ReorderBody);
    return c.json(await reorder(sql, uuidParam(c, 'id'), entryIds));
  });

  r.get('/:id/reading-order', async (c) => {
    const id = uuidParam(c, 'id');
    const format = c.req.query('format');
    if (format === 'tree') return c.json(await readingTree(sql, id));
    const order = await readingOrder(sql, id);
    if (format === 'md') {
      const name = order.tree.collection.name.replace(/[^\w\- ]+/g, '').trim() || 'reading-order';
      return c.body(toMarkdown(order), 200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}.md"`,
      });
    }
    return c.json(order);
  });

  return r;
}
