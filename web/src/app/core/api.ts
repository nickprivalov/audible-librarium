import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AudibleLocaleCode,
  AudibleLoginStart,
  AudibleStatus,
  Book,
  BookPatchBody,
  BookSummary,
  CatalogItem,
  CollectionCreateBody,
  CollectionDetail,
  CollectionEntry,
  CollectionPatchBody,
  CollectionSummary,
  CollectionTreeNode,
  EntryCreateBody,
  ReadingOrder,
  ReadingTreeNode,
  SyncResult,
} from '@librarium/shared';

export interface BookFilters {
  q?: string;
  series?: string;
  author?: string;
  tag?: string;
  owned?: boolean;
  finished?: boolean;
  sort?: 'title' | 'series' | 'author' | 'purchased' | 'released';
}

export interface Facets {
  series: string[];
  authors: string[];
  tags: string[];
}

export const coverUrl = (bookId: string) => `/api/books/${bookId}/cover`;

/** Thin promise-based wrapper over the REST API. */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  private get<T>(url: string, params?: Record<string, unknown>) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    return firstValueFrom(this.http.get<T>(`/api${url}`, { params: p }));
  }
  private send<T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, body?: unknown) {
    return firstValueFrom(this.http.request<T>(method, `/api${url}`, { body }));
  }

  // auth
  me = () => this.get<{ authenticated: boolean }>('/auth/me');
  login = (password: string) => this.send<{ ok: true }>('POST', '/auth/login', { password });
  logout = () => this.send<{ ok: true }>('POST', '/auth/logout');

  // audible
  audibleStatus = () => this.get<AudibleStatus>('/audible/status');
  audibleLoginStart = (locale: AudibleLocaleCode) => this.send<AudibleLoginStart>('POST', '/audible/login/start', { locale });
  audibleLoginFinish = (redirectUrl: string) => this.send<AudibleStatus>('POST', '/audible/login/finish', { redirectUrl });
  audibleDisconnect = () => this.send<AudibleStatus>('DELETE', '/audible');
  sync = () => this.send<SyncResult>('POST', '/audible/sync');
  catalogLookup = (asin: string) => this.get<CatalogItem>(`/audible/catalog/${encodeURIComponent(asin)}`);
  catalogSearch = (q: string) => this.get<CatalogItem[]>('/audible/search', { q });
  addPlaceholder = (asin: string) => this.send<Book>('POST', '/audible/placeholder', { asin });

  // books
  books = (f: BookFilters = {}) => this.get<BookSummary[]>('/books', f as Record<string, unknown>);
  facets = () => this.get<Facets>('/books/facets');
  book = (id: string) => this.get<Book>(`/books/${id}`);
  patchBook = (id: string, patch: BookPatchBody) => this.send<Book>('PATCH', `/books/${id}`, patch);

  // collections
  tree = () => this.get<CollectionTreeNode[]>('/collections/tree');
  collection = (id: string) => this.get<CollectionDetail>(`/collections/${id}`);
  createCollection = (b: CollectionCreateBody) => this.send<CollectionSummary>('POST', '/collections', b);
  patchCollection = (id: string, b: CollectionPatchBody) => this.send<CollectionDetail>('PATCH', `/collections/${id}`, b);
  deleteCollection = (id: string) => this.send<{ deleted: number }>('DELETE', `/collections/${id}`);
  addEntry = (id: string, b: EntryCreateBody) => this.send<CollectionEntry[]>('POST', `/collections/${id}/entries`, b);
  patchEntry = (id: string, entryId: string, note: string) =>
    this.send<CollectionEntry[]>('PATCH', `/collections/${id}/entries/${entryId}`, { note });
  deleteEntry = (id: string, entryId: string) => this.send<CollectionEntry[]>('DELETE', `/collections/${id}/entries/${entryId}`);
  reorder = (id: string, entryIds: string[]) => this.send<CollectionEntry[]>('PUT', `/collections/${id}/order`, { entryIds });
  readingOrder = (id: string) => this.get<ReadingOrder>(`/collections/${id}/reading-order`);
  readingTree = (id: string) =>
    this.get<Extract<ReadingTreeNode, { kind: 'collection' }>>(`/collections/${id}/reading-order`, { format: 'tree' });
  markdownUrl = (id: string) => `/api/collections/${id}/reading-order?format=md`;
}

/** Extracts the server's {error} message from an HttpErrorResponse. */
export function errorMessage(e: unknown): string {
  const err = e as { error?: { error?: string }; message?: string; status?: number };
  return err?.error?.error ?? err?.message ?? 'Something went wrong';
}
