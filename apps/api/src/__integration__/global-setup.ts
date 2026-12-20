import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { Client } from 'pg';

import { resolveTestDatabase } from './test-database';

/** Directory holding `prisma.config.ts`, which the Prisma CLI must run from. */
const API_ROOT = resolve(__dirname, '../..');

/** Postgres error code for "database already exists", which a parallel run may race us to. */
const DUPLICATE_DATABASE = '42P04';

/**
 * Jest global setup: create the test database when missing, add the two Supabase roles the
 * migrations grant against, and apply every migration.
 *
 * Migrations go through the Prisma CLI exactly as CI applies them to production. The CLI's config
 * loads `apps/api/.env` unless `PRISMA_ENV_FILE` names another file, so a throwaway env file holding
 * only the test URL is written for it: the development database is never in reach.
 */
export default async function globalSetup(): Promise<void> {
  const database = resolveTestDatabase();

  await prepareDatabase(database.adminUrl, database.name);

  const dir = mkdtempSync(join(tmpdir(), 'guild-isolation-'));
  try {
    const envFile = join(dir, '.env');
    // Empty DIRECT_DATABASE_URL: prisma.config.ts prefers it over DATABASE_URL when set.
    writeFileSync(
      envFile,
      `DATABASE_URL=${database.url}\nDIRECT_DATABASE_URL=\n`,
    );

    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      cwd: API_ROOT,
      env: { ...process.env, PRISMA_ENV_FILE: envFile },
      stdio: 'inherit',
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Create the database and the roles the migrations expect from Supabase.
 * @param adminUrl - URL of the server's `postgres` database
 * @param name - Name of the test database to create
 */
async function prepareDatabase(adminUrl: string, name: string): Promise<void> {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();

  try {
    // `anon` / `authenticated` do not exist on a plain Postgres; docker/initdb makes them locally,
    // a CI service container has no such hook. Roles are per server, so this is idempotent.
    for (const role of ['anon', 'authenticated']) {
      await client.query(
        `DO $$ BEGIN
           IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${role}') THEN
             CREATE ROLE "${role}" NOLOGIN;
           END IF;
         END $$`,
      );
    }

    const existing = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (existing.rowCount === 0) {
      // The name passed the `_test` suffix check; quote it anyway since it cannot be a parameter.
      await client
        .query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`)
        .catch((error: { code?: string }) => {
          if (error.code !== DUPLICATE_DATABASE) throw error;
        });
    }
  } finally {
    await client.end();
  }
}
