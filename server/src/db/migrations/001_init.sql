-- Books: synced Audible metadata + user-owned fields (notes/rating/tags never touched by sync).
CREATE TABLE books (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asin                text NOT NULL UNIQUE,
  title               text NOT NULL,
  subtitle            text,
  authors             text[] NOT NULL DEFAULT '{}',
  narrators           text[] NOT NULL DEFAULT '{}',
  isbns               text[] NOT NULL DEFAULT '{}',
  series_name         text,
  series_position     text,
  series_sort         double precision,
  duration_minutes    integer,
  release_date        date,
  purchase_date       timestamptz,
  cover_url           text,
  summary             text,
  -- false = catalog placeholder (not bought) or no longer in library
  owned               boolean NOT NULL DEFAULT false,
  percent_complete    real,
  is_finished         boolean NOT NULL DEFAULT false,
  progress_synced_at  timestamptz,
  audible_raw         jsonb,
  synced_at           timestamptz,
  notes               text NOT NULL DEFAULT '',
  rating              smallint CHECK (rating BETWEEN 1 AND 5),
  tags                text[] NOT NULL DEFAULT '{}',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX books_tags_idx ON books USING gin (tags);
CREATE INDEX books_authors_idx ON books USING gin (authors);
CREATE INDEX books_series_idx ON books (series_name, series_sort);

CREATE TABLE collections (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_ordered  boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Unified child list: books and sub-collections interleave in one sequence.
-- child_collection_id UNIQUE ⇒ every collection has at most one parent (a tree).
CREATE TABLE collection_entries (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id       uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  position            integer NOT NULL,
  book_id             uuid REFERENCES books(id) ON DELETE CASCADE,
  child_collection_id uuid UNIQUE REFERENCES collections(id) ON DELETE CASCADE,
  note                text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(book_id, child_collection_id) = 1),
  CHECK (child_collection_id IS DISTINCT FROM collection_id),
  UNIQUE (collection_id, book_id)
);
CREATE INDEX collection_entries_order_idx ON collection_entries (collection_id, position);
CREATE INDEX collection_entries_book_idx ON collection_entries (book_id);

-- Single linked Audible account; credentials AES-256-GCM encrypted.
CREATE TABLE audible_account (
  id              smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  locale          text NOT NULL,
  credentials_enc text NOT NULL,
  last_sync_at    timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now()
);
