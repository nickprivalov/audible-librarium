import { z } from 'zod';

// ---------- Audible ----------
export const AUDIBLE_LOCALES = ['com', 'co.uk', 'ca', 'com.au', 'de', 'fr', 'it', 'es', 'in', 'co.jp'] as const;
export type AudibleLocaleCode = (typeof AUDIBLE_LOCALES)[number];

// ---------- Request bodies (validated server-side) ----------
export const LoginBody = z.object({ password: z.string().min(1) });

export const AudibleLoginStartBody = z.object({ locale: z.enum(AUDIBLE_LOCALES) });
export const AudibleLoginFinishBody = z.object({ redirectUrl: z.string().min(10) });

const tag = z.string().trim().min(1).max(50);
export const BookPatchBody = z
  .object({
    notes: z.string().max(100_000).optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    tags: z.array(tag).max(50).optional(),
  })
  .strict();

export const PlaceholderBody = z.object({ asin: z.string().trim().regex(/^[A-Z0-9]{10}$/i, 'Invalid ASIN') });

export const CollectionCreateBody = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(10_000).optional(),
  isOrdered: z.boolean().optional(),
  /** Create as sub-collection of this collection (appended as last entry). */
  parentId: z.string().uuid().optional(),
  note: z.string().max(10_000).optional(),
});

export const CollectionPatchBody = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(10_000).optional(),
    isOrdered: z.boolean().optional(),
  })
  .strict();

export const EntryCreateBody = z
  .object({
    bookId: z.string().uuid().optional(),
    /** Existing collection: moved under this one. */
    childCollectionId: z.string().uuid().optional(),
    note: z.string().max(10_000).optional(),
    /** Insert at index (0-based). Default: append. */
    position: z.number().int().min(0).optional(),
  })
  .refine((b) => (b.bookId ? 1 : 0) + (b.childCollectionId ? 1 : 0) === 1, {
    message: 'Provide exactly one of bookId or childCollectionId',
  });

export const EntryPatchBody = z.object({ note: z.string().max(10_000) }).strict();

export const ReorderBody = z.object({ entryIds: z.array(z.string().uuid()) });

export type LoginBody = z.infer<typeof LoginBody>;
export type AudibleLoginStartBody = z.infer<typeof AudibleLoginStartBody>;
export type AudibleLoginFinishBody = z.infer<typeof AudibleLoginFinishBody>;
export type BookPatchBody = z.infer<typeof BookPatchBody>;
export type PlaceholderBody = z.infer<typeof PlaceholderBody>;
export type CollectionCreateBody = z.infer<typeof CollectionCreateBody>;
export type CollectionPatchBody = z.infer<typeof CollectionPatchBody>;
export type EntryCreateBody = z.infer<typeof EntryCreateBody>;
export type EntryPatchBody = z.infer<typeof EntryPatchBody>;
export type ReorderBody = z.infer<typeof ReorderBody>;

// ---------- Response shapes (dates are ISO strings over JSON) ----------
export interface BookSummary {
  id: string;
  asin: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  narrators: string[];
  seriesName: string | null;
  seriesPosition: string | null;
  durationMinutes: number | null;
  hasCover: boolean;
  owned: boolean;
  percentComplete: number | null;
  isFinished: boolean;
  rating: number | null;
  tags: string[];
}

export interface BookCollectionRef {
  collectionId: string;
  name: string;
  entryId: string;
  note: string;
}

export interface Book extends BookSummary {
  isbns: string[];
  releaseDate: string | null;
  purchaseDate: string | null;
  summary: string | null;
  notes: string;
  syncedAt: string | null;
  progressSyncedAt: string | null;
  collections: BookCollectionRef[];
}

export interface CollectionSummary {
  id: string;
  name: string;
  description: string;
  isOrdered: boolean;
}

export interface CollectionTreeNode extends CollectionSummary {
  /** Books directly in this collection. */
  bookCount: number;
  children: CollectionTreeNode[];
}

export interface CollectionEntry {
  id: string;
  position: number;
  note: string;
  book: BookSummary | null;
  collection: (CollectionSummary & { bookCount: number }) | null;
}

export interface CollectionDetail extends CollectionSummary {
  ancestors: { id: string; name: string }[];
  entries: CollectionEntry[];
}

export type ReadingTreeNode =
  | {
      kind: 'collection';
      entryId: string | null;
      note: string;
      collection: CollectionSummary;
      children: ReadingTreeNode[];
    }
  | { kind: 'book'; entryId: string; note: string; book: BookSummary };

export type ReadingRow =
  | { kind: 'section'; depth: number; step: string | null; collection: CollectionSummary; note: string }
  | { kind: 'book'; depth: number; step: string; seq: number; book: BookSummary; note: string };

export interface ReadingOrder {
  tree: Extract<ReadingTreeNode, { kind: 'collection' }>;
  rows: ReadingRow[];
  totalBooks: number;
  finishedBooks: number;
}

export interface AudibleStatus {
  connected: boolean;
  locale: AudibleLocaleCode | null;
  lastSyncAt: string | null;
}

export interface AudibleLoginStart {
  loginUrl: string;
  expiresAt: string;
}

export interface SyncResult {
  total: number;
  added: number;
  updated: number;
  removed: number;
  progressUpdated: number;
}

export interface CatalogItem {
  asin: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  narrators: string[];
  seriesName: string | null;
  seriesPosition: string | null;
  durationMinutes: number | null;
  coverUrl: string | null;
  releaseDate: string | null;
  /** Local book id if already known (owned or placeholder). */
  bookId: string | null;
}

export interface ApiError {
  error: string;
  details?: unknown;
}
