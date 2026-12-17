import { pageArgs, toPage } from '../paging/paging';

describe('pageArgs', () => {
  it('reads the first page from the start', () => {
    expect(pageArgs({ page: 1, pageSize: 10 })).toEqual({ skip: 0, take: 10 });
  });

  it('skips every row of the pages before', () => {
    expect(pageArgs({ page: 3, pageSize: 20 })).toEqual({ skip: 40, take: 20 });
  });
});

describe('toPage', () => {
  it('wraps the rows with the total and the query they answer', () => {
    expect(toPage(['a', 'b'], 12, { page: 2, pageSize: 10 })).toEqual({
      items: ['a', 'b'],
      total: 12,
      page: 2,
      pageSize: 10,
    });
  });
});
