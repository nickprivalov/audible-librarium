import postgres from 'postgres';

/** snake_case columns ⇄ camelCase JS keys. */
export function createDb(url: string, opts: { max?: number } = {}) {
  return postgres(url, {
    max: opts.max ?? 10,
    transform: postgres.camel,
    onnotice: () => {},
  });
}

export type Sql = ReturnType<typeof createDb>;
