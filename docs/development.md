# Development

How to set up and work on Guild Manager locally. The short "just get it running" version lives in
the [root README](../README.md); this file adds the configuration details, the commands, and the
places people usually get stuck.

## 1. Requirements

| | Version | Notes |
|---|---|---|
| Node.js | 24 | pinned in `.nvmrc`; `engines.node` + `engineStrict` make a wrong version fail `pnpm install` |
| pnpm | 12 | pinned in the root `package.json` (`packageManager`); `corepack enable pnpm` picks up that exact version |
| Docker | any supported release | runs PostgreSQL, and optionally the whole stack (section 5). Podman runs the database too, see section 4 |
| `openssl` | | to generate `AUTH_SECRET` |

The root `package.json` declares no scripts, so there is nothing to run from the repo root. Run an
app's scripts in either of two ways:

```bash
pnpm --filter api dev        # from the repo root
cd apps/api && pnpm dev      # or from inside the app
```

The filter names are `api`, `web`, `@guild/shared`.

## 2. First-time setup

```bash
pnpm install
```

The `postinstall` script of `apps/api` runs `prisma generate`, which emits the Prisma Client into
`apps/api/src/generated/prisma` (that directory is **not committed**).

Create the two env files from their templates:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Generate a key and put it in **both** files:

```bash
openssl rand -hex 32
```

A third env file, `.env` at the repo root, configures the database container. It is optional — the
compose file carries the same defaults — so copy it only to change them:

```bash
cp .env.example .env
```

## 3. Environment variables

### `apps/api/.env`

Validated with Zod at boot (`src/config/env.validation.ts`) — if a variable is missing or malformed
the app dies immediately with a Vietnamese error message instead of half-running.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | | `development` | `development` \| `production` \| `test` |
| `PORT` | | `3001` | API port (3000 is reserved for Next.js) |
| `DATABASE_URL` | ✅ | — | Postgres connection string, used by the runtime **and** the Prisma CLI |
| `DIRECT_DATABASE_URL` | | empty | Read by the Prisma CLI only (`migrate:prod`, `db:seed`). Leave empty locally |
| `WEB_ORIGIN` | | `http://localhost:3000` | Origin allowed through CORS |
| `WEB_PREVIEW_PROJECT` | | empty | The web app's Vercel project name — also lets that project's preview domains through CORS. Leave empty locally |
| `AUTH_SECRET` | ✅ | — | JWT signing key, at least 32 characters — **must match `apps/web`** |
| `DISCORD_CLIENT_ID` | ✅ | — | Discord Application client id (Developer Portal → OAuth2) |
| `DISCORD_CLIENT_SECRET` | ✅ | — | Discord Application client secret — API only, never the web app |
| `DISCORD_REDIRECT_URI` | ✅ | — | Must match a Redirect declared in the Developer Portal **character for character**; locally `http://localhost:3001/api/auth/discord/callback` |
| `DISCORD_ADMIN_IDS` | | empty | Rescue Discord IDs, comma-separated. They always sign in as `ADMIN`, even with no matching `Character` — the only way in before anyone has been linked |
| `DISCORD_PUBLIC_KEY` | ✅ | — | Application public key (Developer Portal → General Information), 64 hex characters. Verifies the Ed25519 signature on every interaction webhook — **the API refuses to boot without it** |
| `DISCORD_GUILD_ID` | ✅ | — | Id of the **test** Discord server (Developer Mode → right-click the server → Copy Server ID). The "Bang hội" settings tab lists this server's roles and channels, and `discord:register` registers the commands there — **the API refuses to boot without it** |
| `DISCORD_BOT_TOKEN` | ✅ | — | Developer Portal → Bot → Reset Token, shown exactly once. Read by `pnpm --filter api discord:register` **and** by the running app, which posts the daily attendance reminder with it — **the API refuses to boot without it** |
| `CRON_SECRET` | ✅ | — | Secret guarding `GET /api/cron/attendance-reminder`; Vercel Cron sends it as `Authorization: Bearer …`. At least 32 characters (`openssl rand -hex 32`). Cron never fires locally, so any value of the right length does — **the API refuses to boot without it** |
| `DISCORD_ENV_FILE` | script only | `.env` | Which file `discord:register` reads. Local and production are two **different** Discord Applications, so production registers with `DISCORD_ENV_FILE=.env.production`. Exactly one file is loaded, never merged — a named file that is missing is an error, not a silent fall back to `.env` |

`DIRECT_DATABASE_URL` is deliberately **absent** from `envSchema`: the runtime must never touch it.

Each Guild's Discord role and its seven channels are **not** environment variables: an Admin picks
them in `/thiet-lap`, tab "Bang hội", from the server named by `DISCORD_GUILD_ID` (or types
`/cau-hinh-kenh` in a channel). Until a Guild's role is picked, it is "not linked to Discord" and the
bot refuses to ping it, naming the Guild. A leftover `DISCORD_GUILD_ROLE_ID` or
`DISCORD_*_CHANNEL_ID` line in an old `.env` is ignored.

### `.env` at the repo root

Read by `docker-compose.yml` alone, and optional: every value has the same default in the compose
file. Copy it from `.env.example` when the defaults do not suit you.

| Variable | Default | Purpose |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | postgres/postgres/guild_manager | Credentials of the dev database container — **must match `DATABASE_URL`** in `apps/api/.env` |
| `POSTGRES_PORT` | `5432` | Host port the container publishes. Change it when 5432 is taken, and change the port in `DATABASE_URL` to match |

### `.env.local` at the repo root

Developer tooling only, and entirely optional — no app reads it.

| Variable | Purpose |
|---|---|
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway key used by `packages/ci-triage` to classify why a CI run went red. Without it the tool prints one line and exits 0 — see [`ci-triage.md`](ci-triage.md) |

### `apps/web/.env.local`

| Variable | Purpose |
|---|---|
| `AUTH_SECRET` | Verifies the JWT signed by the API (HMAC-SHA256) — must equal the API's value |
| `NEXT_PUBLIC_API_URL` | Backend base URL, defaults to `http://localhost:3001/api` |
| `API_INTERNAL_URL` | Server-side override of the URL above for the requests the web server makes itself, set by the Docker `dev` profile only: the browser calls the API on `localhost`, the web container calls it as `api`. A link the browser follows (the Discord login) always uses `NEXT_PUBLIC_API_URL` (`PUBLIC_API_URL` in `config/api.ts`). Leave it unset when running on the host |

The web app **never** connects to the database. There are no Supabase variables on the web side.

## 4. Local database

```bash
pnpm --filter api db:up          # start postgres:17-alpine (container guild-manager-db)
pnpm --filter api prisma:migrate # create the tables (prisma migrate dev)
pnpm --filter api db:seed        # the guild roster, re-runnable
```

Data lives in the `guild-manager-db-data` volume, so `db:down` does not lose it. To wipe everything:

```bash
pnpm --filter api db:reset       # down -v && up  → run migrate + seed again afterwards
```

The roster is read from `seed-data.json` at the repo root — real guild data, so it is **not
committed** (`.gitignore` catches it). Start from the committed example:

```bash
cp seed-data-example.json seed-data.json   # then edit it for your own guild
```

If you are working on this guild's instance, ask an admin for the current copy instead. Either way,
without the file `db:seed` fails with a message telling you this.

Format is an array of `{ id, name, guildClass, guildId }`:

- `id` — primary key, any unique string. The example follows the same `slug-suffix` scheme the API
  generates for characters added through the UI (`characters.lib.ts`), which keeps ids looking
  consistent whichever way they were created.
- `name` - display name, must be unique within one Guild in the file.
- `guildClass` — one of the `GuildClass` enum values in `packages/shared/enums`.
- `guildId` - the Guild row the member belongs to: `giang-ho` or `lon-ton`.

The file is validated with Zod before anything is written, so a typo in `guildClass` is a clear
error rather than a bad row in the database.

`db:seed` matches on **name within the same Guild**, so re-running it keeps each existing character's id - and therefore
their attendance records and formation slots. It only inserts and updates; it never deletes anyone
dropped from the file. Remove those through the admin UI, where you can see what cascades.

### Guild isolation tests

`pnpm --filter api test:isolation` runs the suite in `apps/api/src/__integration__/` against a real
PostgreSQL with two Guilds seeded: an actor of one Guild holding an id of the other must get 404. The
mocked-Prisma specs cannot see whether a query really filters; this suite can.

```bash
pnpm --filter api db:up          # the local container, if it is not running
pnpm --filter api test:isolation
```

The suite creates its own database, `guild_manager_test`, on the local server (default
`postgresql://postgres:postgres@localhost:5432/guild_manager_test`), creates the `anon` and
`authenticated` roles when missing, and applies every migration. Set `TEST_DATABASE_URL` to use
another database. It never reads `DATABASE_URL` or `apps/api/.env`, and it refuses a name that does
not end in `_test`, a non-local host, or a URL equal to `DATABASE_URL`, so the development and
production databases are out of reach. Files in that folder ending in `.int-spec.ts` belong to the
suite; plain `pnpm test` does not run them. CI runs the same command in the `Guild isolation test`
job, with a Postgres service container.

> **Container runtime:** the `db:*` scripts call `docker compose`. On a machine using Podman instead
> of Docker, export `DOCKER_HOST=unix:///run/user/$UID/podman/podman.sock` (the Podman socket must be
> running: `systemctl --user start podman.socket`), or switch those three scripts to `podman compose`
> in `apps/api/package.json` — `docker-compose.yml` is shared and needs no changes. The `dev` profile
> of section 5 is Docker-only: it builds an image, which `podman compose` does not do the same way.
>
> If both are installed you must pick one: each runtime keeps its own containers and volumes, so
> `podman compose up` and `docker compose up` create two different databases and whichever starts
> second fails with `bind host port 0.0.0.0:5432: address already in use`.

## 5. Running in development

Two ways, same result. On the host, in two terminals:

```bash
pnpm --filter api dev    # http://localhost:3001/api — watch mode
pnpm --filter web dev    # http://localhost:3000
```

Or the whole stack in Docker, one terminal, from the repo root:

```bash
docker compose --profile dev up          # database + API + web
docker compose --profile dev down        # stop everything
```

Both apps hot-reload: the workspace is bind-mounted, so `nest start --watch` and `next dev` see a
save on the host the same way they do outside a container. The ports and URLs are identical, and
`apps/api/.env` / `apps/web/.env.local` are the same env files — the profile only overrides
`DATABASE_URL` (the database is `db`, not `localhost`) and sets `API_INTERNAL_URL` for the web
container.

> **Why the api `dev` script passes `--no-shell`.** By default `nest start --watch` launches the app
> through `sh -c`, so the process it holds a handle on is the shell, not Node. To kill the app on
> rebuild it then walks the process tree with the `ps` command, which `node:24-bookworm-slim` does
> not ship. The kill silently reached only the shell, Node was orphaned to PID 1 still holding 3001,
> and every later rebuild died with `EADDRINUSE`, permanently, until the container was recreated.
> `--no-shell` makes the app a direct child of the CLI, so the handle it holds is the process it has
> to kill and no `ps` lookup is involved. Do not drop the flag; installing `procps` in the image
> would paper over the same hole.

What the profile adds beyond the `db` service:

| Service | Role |
|---|---|
| `deps` | Runs `pnpm install` and builds `@guild/shared` into the shared `node_modules` volumes, then exits. `api` and `web` wait for it, so the two never install concurrently over one lockfile |
| `api` | `pnpm --filter api dev` on port 3001, started once `db` is healthy |
| `web` | `pnpm --filter web dev` on port 3000 |

`node_modules` and `apps/web/.next` live in named volumes, never on the host: the containers install
Linux binaries (Prisma, SWC, Tailwind) that would otherwise overwrite the host's.
The first `up` therefore installs the workspace once inside Docker, which takes a minute; later
starts reuse the volume. Prisma Client and `packages/shared/dist` **are** written to the host, since
both are plain generated code and keeping one copy avoids a stale build after switching modes.

> **Coming from an older checkout:** the compose file used to live in `apps/api/`, which put its
> container and its data volume under the Compose project `api`. The move to the root renames the
> project, so the old container blocks the new one by name and the old volume is no longer the one
> being read. Do this once, starting with the old container:
>
> ```bash
> docker rm -f guild-manager-db     # the container from the old project
> ```
>
> To keep the rows you already have, copy the old volume into the new one:
>
> ```bash
> docker volume create guild-manager-db-data
> docker run --rm -v api_guild-manager-db-data:/from:ro -v guild-manager-db-data:/to \
>   alpine sh -c 'cp -a /from/. /to/'
> ```
>
> Or skip the copy and rebuild from scratch with `pnpm --filter api db:up` + `prisma:migrate` +
> `db:seed`. Either way the old volume is now dead weight, so drop it last — and only once the new
> setup is up and you have seen your data:
>
> ```bash
> docker volume rm api_guild-manager-db-data
> ```

Migrations and seeding still run on the host (`pnpm --filter api prisma:migrate`, `db:seed`) — they
reach the same database through the published port.

- Health check: `curl http://localhost:3001/api/health` → `{"status":"ok","db":"up",...}`
- Swagger UI: <http://localhost:3001/docs> (JSON spec at `/docs-json`) — disabled when `NODE_ENV=production`
- Sign in: <http://localhost:3000/dang-nhap> → **Đăng nhập bằng Discord**. Create an application at
  <https://discord.com/developers/applications>, add `http://localhost:3001/api/auth/discord/callback`
  under OAuth2 → Redirects, and put your own Discord ID in `DISCORD_ADMIN_IDS` so you can get in
  before any `Character` has a `discordId`

## 6. Common commands

### Backend (`pnpm --filter api …`)

| Command | Purpose |
|---|---|
| `dev` | Watch mode |
| `build` / `start:prod` | Webpack build to `dist/main.js` / run the build |
| `lint` | ESLint + Prettier, including the rule blocking cross-layer imports |
| `format:check` | Prettier in check mode — what CI runs |
| `typecheck` | `tsc --noEmit`, no build output |
| `test` | Unit tests (Jest) |
| `test:isolation` | Guild isolation suite on a real PostgreSQL, see section 4 |
| `prisma:generate` | Regenerate the Prisma Client |
| `prisma:migrate` | `migrate dev` — create a new migration from schema changes |
| `prisma:status` | How many migrations the local database is behind |
| `prisma:studio` | Open Prisma Studio |
| `db:up` / `db:down` / `db:reset` | Postgres container lifecycle (`docker compose -f ../../docker-compose.yml`, `db` service only). `db:down` **stops** the container rather than removing it — the compose file is shared with the `dev` profile now, and `docker compose down` there would take the API and web containers with it |
| `db:seed` | Load the roster from `seed-data.json` |
| `db:fix-deadlines` | One-off: bring the open and next week's deadlines back under the cap |
| `discord:register` | Push the slash-command list to Discord — by hand, never from CI |
| `migrate:prod` / `migrate:prod:status` | Apply / inspect migrations on the real database (reads `.env.production`) |

### Frontend (`pnpm --filter web …`)

| Command | Purpose |
|---|---|
| `dev` | Next.js dev server |
| `build` / `start` | Production build / run the build |
| `lint` | ESLint (`eslint-config-next`) |
| `typecheck` | `tsc --noEmit` |
| `test` / `test:watch` | Vitest |

### Tooling (`pnpm --filter @guild/ci-triage …`)

| Command | Purpose |
|---|---|
| `triage` | Classify why the newest failed CI run on this branch went red. `--run <id>`, `--json`, `--no-cache` |
| `lint` / `format:check` / `typecheck` / `test` | The same four checks the `Lint & typecheck tooling` job runs |

See [`ci-triage.md`](ci-triage.md).

Add a shadcn component (run inside `apps/web`):

```bash
pnpm dlx shadcn@latest add <component-name>
```

## 7. Workflows

### Changing the database schema

1. Edit `apps/api/prisma/schema.prisma`.
2. `pnpm --filter api prisma:migrate` → name the migration in unaccented Vietnamese, e.g.
   `character_id_la_game_id`.
3. Enums in the schema must **keep matching values** with `packages/shared/enums` —
   `src/__tests__/prisma-enum-sync.spec.ts` fails when they drift. Run `prisma:migrate` (which
   regenerates the client) before the test; it compares against the generated client.
4. Commit the whole migration directory.

### Adding new code (backend module, frontend feature, shared type…)

Where new code belongs is documented in [`architecture.md`](architecture.md), section 7 "Where new
behavior goes". Editing `packages/shared` updates the **types** in both apps as soon as you save, but
the runtime loads `packages/shared/dist`, so rebuild it before expecting **either app** to behave
differently — a running `next dev` reads `dist` just as the API does:

```bash
pnpm --filter @guild/shared build
```

## 8. Before committing

```bash
pnpm --filter api lint && pnpm --filter api typecheck && pnpm --filter api test
pnpm --filter web lint && pnpm --filter web typecheck && pnpm --filter web test
```

That is the whole of what the six *code* checks run, minus the two builds; the seventh, the Guild isolation test, is `pnpm --filter api test:isolation` above. Three more run on a pull request without a local equivalent - the SonarQube quality gate, dependency review and Trivy - for ten required checks in total; see [`production.md`](production.md) §6.

Never commit: `.env*` (except `.env.example`), `apps/api/src/generated/`, `dist/`, `.next/`.

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| API boot fails with `Biến môi trường không hợp lệ` | Read the list printed right below the message — usually a missing `AUTH_SECRET` or a key shorter than 32 characters |
| Login succeeds but `/xep-team` bounces back to the home page | The web `AUTH_SECRET` differs from the API's → the web app fails to verify the JWT |
| `P1001 Can't reach database server` | The container is not running (`db:up`), or `POSTGRES_PORT` disagrees with the port in `DATABASE_URL` |
| Prisma Client reports missing types after a schema change | Run `pnpm --filter api prisma:generate` |
| CORS blocks requests from the web app | `WEB_ORIGIN` must match the origin you are actually browsing (port included) |
| Port 3000/3001 already in use | Change `PORT` (api) and `NEXT_PUBLIC_API_URL` (web) to match |
| `db:up` fails with a socket error on Podman | `DOCKER_HOST` is missing — see section 4 |
| `docker compose --profile dev up` fails on `env_file` | `apps/api/.env` or `apps/web/.env.local` does not exist yet — see section 2 |
| A dependency added on the host is missing inside the containers | `deps` only installs on `up`; run `docker compose --profile dev up -d --force-recreate deps` (or restart the stack) after changing a `package.json` |
| A change to `apps/web/app/globals.css` never reaches the browser in the `dev` profile, even after a restart (new utilities show up, new rules in the file do not) | Turbopack serves the file from its cache in the `guild-manager_web-next` volume, which outlives the container. `docker compose --profile dev rm -sf web api deps && docker volume rm guild-manager_web-next && docker compose --profile dev up -d` rebuilds it (`api` and `deps` mount the same volume, so they have to go too) |
| Port 3000/3001 already in use when starting the profile | A host-side `pnpm dev` is still running — the two modes publish the same ports and cannot share them |
| `EADDRINUSE :::3001` inside `guild-manager-api` after a save, then on every save after that | An earlier app process was orphaned instead of killed and still holds the port. `docker compose restart api` clears it; if it comes back, check that `apps/api`'s `dev` script still passes `--no-shell` (see section 5) |

## See also

- [`architecture.md`](architecture.md) — system architecture, layer boundaries, where new code goes
- [`production.md`](production.md) — build, deploy, the real database
- [`ci-triage.md`](ci-triage.md) — what to do when CI goes red
- [`apps/api/README.md`](../apps/api/README.md) — backend details
- [`apps/web/README.md`](../apps/web/README.md) — frontend details
- `docs/specs/` and `docs/plans/` — design specs and plans for work in progress
- `docs/archive/` — finished specs and plans; history, not a source of truth
