import type { Page, PageQuery } from '@signage/shared-types';

export interface Choice {
  id: string;
  name: string;
}

const LIMIT = 100;

/** Loads a whole list, for pickers that have to offer everything. */
export async function allPages<T>(list: (query: PageQuery) => Promise<Page<T>>): Promise<T[]> {
  const first = await list({ limit: LIMIT });
  const rest = await Promise.all(
    Array.from({ length: Math.ceil(first.total / LIMIT) - 1 }, (_, index) =>
      list({ page: index + 2, limit: LIMIT }),
    ),
  );
  return [first, ...rest].flatMap(({ items }) => items);
}

/** Only what a picker needs, because this is sent to the browser. */
export async function choices(list: (query: PageQuery) => Promise<Page<Choice>>): Promise<Choice[]> {
  return (await allPages(list)).map(({ id, name }) => ({ id, name }));
}
