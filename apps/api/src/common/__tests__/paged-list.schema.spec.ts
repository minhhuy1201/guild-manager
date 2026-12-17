import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  pageQuerySchema,
  pagedSchema,
} from '@guild/shared/schemas';
import { z } from 'zod';

describe('pageQuerySchema', () => {
  it('fills page 1 and the default size when the query string carries neither', () => {
    expect(pageQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
    });
  });

  it('reads page and size from query-string text', () => {
    expect(pageQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each(PAGE_SIZE_OPTIONS)('accepts the offered size %d', (size) => {
    expect(pageQuerySchema.parse({ pageSize: String(size) }).pageSize).toBe(
      size,
    );
  });

  it.each([
    ['page 0', { page: '0' }],
    ['a negative page', { page: '-1' }],
    ['a fractional page', { page: '1.5' }],
    ['a page that is not a number', { page: 'abc' }],
    ['a size outside the offered set', { pageSize: '999' }],
    ['an empty size', { pageSize: '' }],
  ])('rejects %s', (_name, query) => {
    expect(pageQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('pagedSchema', () => {
  const schema = pagedSchema(z.object({ id: z.string() }));

  it('accepts one page with its total', () => {
    const page = { items: [{ id: 'a' }], total: 11, page: 2, pageSize: 10 };

    expect(schema.parse(page)).toEqual(page);
  });

  it('accepts a page past the last one: no items, the real total', () => {
    expect(
      schema.safeParse({ items: [], total: 11, page: 9, pageSize: 10 }).success,
    ).toBe(true);
  });

  it('rejects a page without its total', () => {
    expect(
      schema.safeParse({ items: [{ id: 'a' }], page: 1, pageSize: 10 }).success,
    ).toBe(false);
  });

  it('rejects an item that is not the item shape', () => {
    expect(
      schema.safeParse({ items: [{ id: 1 }], total: 1, page: 1, pageSize: 10 })
        .success,
    ).toBe(false);
  });
});
