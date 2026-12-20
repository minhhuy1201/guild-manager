/** Where the integration suite finds its database when `TEST_DATABASE_URL` is not set. */
const LOCAL_TEST_DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5432/guild_manager_test';

/** Every database the suite may touch ends in this, so it can never be the development one. */
const TEST_DATABASE_SUFFIX = '_test';

/** Hosts that are this machine (or this CI job's service container), never a hosted database. */
const LOCAL_HOSTS: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

/** A test database URL that passed the safety checks, split for the setup script. */
export interface TestDatabase {
  /** The URL the suite runs against */
  url: string;
  /** The database name, which the setup creates when missing */
  name: string;
  /** The same server's `postgres` database, which the setup connects to in order to create the name */
  adminUrl: string;
}

/**
 * Resolve the database the isolation suite runs against, and refuse anything that is not a throwaway.
 *
 * The suite wipes and migrates what it points at, so the guard is the whole defence: it never reads
 * `DATABASE_URL` (the development or production database lives there), and it accepts only a local
 * host and a database name ending in `_test`.
 *
 * @param env - The process environment
 * @returns The validated database
 * @throws Error when the URL is malformed, remote, not named `*_test`, or equals `DATABASE_URL`
 */
export function resolveTestDatabase(
  env: Readonly<Record<string, string | undefined>> = process.env,
): TestDatabase {
  const raw = env.TEST_DATABASE_URL || LOCAL_TEST_DATABASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    // Not reporting the parse error: it would echo the URL, which can carry a password.
    throw new Error('TEST_DATABASE_URL is not a valid URL.');
  }

  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!name.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `Refusing to run: the test database name "${name}" must end in "${TEST_DATABASE_SUFFIX}".`,
    );
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Refusing to run: the test database host "${parsed.hostname}" is not local.`,
    );
  }
  if (env.DATABASE_URL && sameDatabase(raw, env.DATABASE_URL)) {
    throw new Error('Refusing to run: TEST_DATABASE_URL equals DATABASE_URL.');
  }

  const admin = new URL(raw);
  admin.pathname = '/postgres';
  admin.search = '';

  return { url: raw, name, adminUrl: admin.toString() };
}

/**
 * Whether two connection strings name the same server and database.
 * @param a - First URL
 * @param b - Second URL
 * @returns true when host, port and database name all match
 */
function sameDatabase(a: string, b: string): boolean {
  try {
    const left = new URL(a);
    const right = new URL(b);

    return (
      left.hostname === right.hostname &&
      left.port === right.port &&
      left.pathname === right.pathname
    );
  } catch {
    // An unparsable DATABASE_URL cannot be the database we were asked to use.
    return false;
  }
}
