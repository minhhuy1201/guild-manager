import { resolveTestDatabase } from './test-database';

describe('resolveTestDatabase', () => {
  it('falls back to the local test database', () => {
    expect(resolveTestDatabase({}).name).toBe('guild_manager_test');
  });

  it('points the admin connection at the postgres database', () => {
    const { adminUrl } = resolveTestDatabase({
      TEST_DATABASE_URL: 'postgresql://u:p@localhost:5433/x_test?schema=public',
    });

    expect(adminUrl).toBe('postgresql://u:p@localhost:5433/postgres');
  });

  it('refuses a database name not ending in _test', () => {
    expect(() =>
      resolveTestDatabase({
        TEST_DATABASE_URL: 'postgresql://u:p@localhost:5432/guild_manager',
      }),
    ).toThrow('must end in "_test"');
  });

  it('refuses a remote host', () => {
    expect(() =>
      resolveTestDatabase({
        TEST_DATABASE_URL:
          'postgresql://u:p@db.example.supabase.co:5432/x_test',
      }),
    ).toThrow('is not local');
  });

  it('refuses the database DATABASE_URL names', () => {
    const url = 'postgresql://u:p@localhost:5432/same_test';

    expect(() =>
      resolveTestDatabase({ TEST_DATABASE_URL: url, DATABASE_URL: url }),
    ).toThrow('equals DATABASE_URL');
  });

  it('does not echo a malformed URL', () => {
    expect(() =>
      resolveTestDatabase({ TEST_DATABASE_URL: 'not a url secret' }),
    ).toThrow(/^TEST_DATABASE_URL is not a valid URL\.$/);
  });
});
