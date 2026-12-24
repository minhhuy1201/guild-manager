# Production

How to build, ship and operate Guild Manager in the real environment.

> **Current status (2026-08-16):** everything is live. The database runs on Supabase (region
> `ap-northeast-1`, free tier); both apps run on Vercel in **production**:
>
> - `apps/api` → `https://guild-manager-api.vercel.app`
> - `apps/web` → `https://mmgh-nth.vercel.app`
>
> Pushing to `main` deploys both, but only after the tests pass — GitHub Actions drives the deploy.
> See section 4.

## 1. Deployment architecture

The diagram and the three constraints that govern everything (the web app never touches the
database, both apps share `AUTH_SECRET`, the API holds a pg pool it reuses across requests) live in
[`architecture.md`](architecture.md), section 1. The third constraint is why the session pooler is
chosen in section 5 — and it survives the move to Vercel Functions, because Vercel's Fluid compute
keeps the instance (and therefore the pool) alive between invocations.

## 2. Build

```bash
pnpm install --frozen-lockfile

pnpm --filter api build     # webpack → apps/api/dist/main.js
pnpm --filter web build     # → apps/web/.next
```

Run the build:

```bash
pnpm --filter api start:prod   # node dist/main
pnpm --filter web start        # next start
```

Things to watch for when building on CI/hosting:

- **Node 24 everywhere.** `.nvmrc` pins it for local shells and CI (`node-version-file`), and every
  package declares `engines.node: 24.x` — which is also what Vercel reads to pick the build and
  function runtime. `engineStrict: true` in `pnpm-workspace.yaml` turns a mismatch into a failed
  install instead of a surprise at runtime.
- The `postinstall` of `apps/api` runs `prisma generate`, which needs `DATABASE_URL` to **exist and
  be a well-formed URL** (it does not need to be reachable).
- This is a pnpm workspace: the host must install from the repo root, not inside `apps/*`.
- **pnpm 12 needs `ENABLE_EXPERIMENTAL_COREPACK=1` on Vercel**, and every project needs its own
  `installCommand`; section 4 explains both failures.
- `packages/shared` **is compiled to JavaScript** (`packages/shared/dist`). Its `prepare` script runs
  `tsc`, so `pnpm install` alone produces the output — no separate build step to remember. The
  `exports` map points `types` at the `.ts` sources and everything else at `dist/*.js`; the runtime
  side cannot point at `.ts`, see section 4.
- Building `apps/web` requires `NEXT_PUBLIC_API_URL`, because `NEXT_PUBLIC_*` variables are inlined
  into the bundle at build time and are not read again at runtime.

## 3. Production environment variables

The real values live in `apps/api/.env.production`, a file that is **not committed** (`.gitignore`
catches `.env.*`). It is not the file the runtime reads; it holds the values needed to run Prisma
commands against the real database from a local machine, and serves as the copy you paste into the
hosting provider's environment variables when deploying.

`apps/api/.env` is always **local** (the Postgres container, see [`development.md`](development.md)).
Do not point it at Supabase: `pnpm dev`, `pnpm prisma:migrate` and `pnpm db:seed` all read that file
by default, and each writes to whatever database it names.

### `apps/api`

| Variable | Production value |
|---|---|
| `NODE_ENV` | `production` — disables Swagger |
| `PORT` | Whatever the provider requires (usually a `PORT` they inject) |
| `DATABASE_URL` | Supabase session pooler, port `5432` |
| `DIRECT_DATABASE_URL` | Same value, **plus `?connect_timeout=30`** — read by the Prisma CLI only |
| `AUTH_SECRET` | `openssl rand -hex 32`, completely different from the dev key, identical to the web one |
| `DISCORD_CLIENT_ID` | Client id of the production Discord Application |
| `DISCORD_CLIENT_SECRET` | Its client secret — mark Sensitive |
| `DISCORD_REDIRECT_URI` | `https://<api-domain>/api/auth/discord/callback`, declared character for character under OAuth2 → Redirects in the Developer Portal |
| `DISCORD_ADMIN_IDS` | The guild admin's Discord ID. **Forget this and nobody can sign in**, because no `Character` has a `discordId` yet |
| `DISCORD_PUBLIC_KEY` | Public key of the production Discord Application (General Information), 64 hex characters. **Set it before the first deploy that ships the bot**: it is required, so a missing value kills the API at boot — and because the web app has no other backend, the whole site goes down with it |
| `DISCORD_GUILD_ID` | Id of the Federation's Discord server (Developer Mode → right-click the server → Copy Server ID), the same value as in `apps/api/.env.production`. The "Bang hội" settings tab lists this server's roles and channels. **Set it before merging the PR that ships the Federation's Discord configuration**: it is required, so a missing value kills the API at boot, and the web app has no other backend |
| `DISCORD_BOT_TOKEN` | Bot token of **this environment's** Discord Application (Bot → Reset Token) - mark Sensitive. The reminder job posts its message with it. **Set it before merging the PR that ships the reminder**: required, so a missing value kills the API at boot |
| `CRON_SECRET` | Secret guarding `GET /api/cron/attendance-reminder`, at least 32 characters (`openssl rand -hex 32`) — mark Sensitive. Vercel attaches it to the scheduled call by itself once the variable exists. **Set it before merging the PR that ships the reminder**: required, so a missing value kills the API at boot |
| `WEB_ORIGIN` | The web app's real origin (`https://…`) — CORS matches this value exactly |
| `WEB_PREVIEW_PROJECT` | The web app's Vercel project name (`mmgh-nth`) — makes CORS also accept that project's preview domains. Optional; omit it and only `WEB_ORIGIN` is allowed |

Each Guild's Discord role, its seven channels and its class channels are **not** environment variables: right after the
deploy, an Admin picks them in `/thiet-lap`, tab "Bang hội" (the migration moved the channels
configured before the Federation to Giang Hồ; the role and the four channels that used to live in
`DISCORD_GUILD_ROLE_ID` and `DISCORD_*_CHANNEL_ID` start empty). Those five old variables are no
longer read; `docs/plans/federation/rollout.md` says when to delete them from Vercel.

`DISCORD_GUILD_ID` also lives in `apps/api/.env.production`, because
`pnpm --filter api discord:register` is run by hand from a developer's machine and is aimed at
that file the same way the Prisma commands are:

```
DISCORD_ENV_FILE=.env.production pnpm --filter api discord:register
```

**Local and production are two different Discord Applications.** Each has its own public key, its
own bot token, its own invite to the server, and — the part that bites — its own single
**Interactions Endpoint URL**. That is why the development tunnel cannot be pointed at the
production application: saving a tunnel URL there would send every real slash command to a laptop.
Exactly one env file is ever loaded, never merged, so a missing `.env.production` fails loudly
instead of quietly registering production's commands against the development application.

The `POSTGRES_*` variables live in the repo root's `.env` and are for `docker-compose.yml` in
development only; production does not need them. Neither does `API_INTERNAL_URL`, which only exists
so the web container can reach the API container.

### `apps/web`

| Variable | Production value |
|---|---|
| `AUTH_SECRET` | Exactly the API's value |
| `NEXT_PUBLIC_API_URL` | `https://<api-domain>/api` — note the `/api` suffix, which is `API_PREFIX` |

> **Never mark a `NEXT_PUBLIC_*` variable as "Sensitive" on Vercel.** A sensitive value is withheld
> from the build, and Next.js then inlines the literal string `[SENSITIVE]` in its place. The bundle
> ships `fetch(\`[SENSITIVE]${path}\`)`, which resolves relative to the web app's own origin, and
> **every API call returns 404 from the web host** — a failure that looks like a broken backend while
> the API is perfectly healthy. This happened on 2026-08-16. These variables are compiled into public
> client JavaScript by definition, so there is nothing to protect. Sensitive is correct for the
> server-side ones (`AUTH_SECRET`, `DATABASE_URL`, …).

### Secrets to rotate before opening this up to outsiders

- [ ] A fresh `AUTH_SECRET` (both apps)
- [ ] A `DISCORD_CLIENT_SECRET` from a Discord Application used only by production
- [ ] A Supabase database password not reused anywhere else

## 4. Deploying the apps

Both apps run on **Vercel**, as two separate projects on the same repo, distinguished by their Root
Directory. The full reasoning is in the
[Vercel deployment spec](archive/specs/2026-08-16-vercel-deployment-design.md).

| Project | Root Directory | Domain |
|---|---|---|
| `mmgh-nth` | `apps/web` | `https://mmgh-nth.vercel.app` |
| `guild-manager-api` | `apps/api` | `https://guild-manager-api.vercel.app` |

`apps/api` runs as a Vercel Function, **not** as a long-lived process — an earlier version of this
document said it needed one. Two things make that work: Vercel's zero-config NestJS detection (it
builds `src/main.ts` as-is, no build config and no serverless handler to write — the `vercel.json`
there only turns Vercel's own git deploys off and pins the region), and Fluid compute,
which keeps the instance alive between invocations so the pg pool is reused. That is why the pooler
choice in section 5 does not change.

**Both projects run their functions in `hnd1` (Tokyo, AWS `ap-northeast-1`)**, pinned by `regions`
in each app's `vercel.json`. That is the Supabase region, and the closest compute region to the guild
in Vietnam. Vercel's default is `iad1` (Washington, D.C.), where every page render crossed the
Pacific twice: web to API, then API to the database for each query. Keep the two projects and the
database in one region; moving one alone brings the round trips back.

### Deploying

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) owns the whole pipeline. Vercel's own git
integration is switched off, so **this workflow is the only path to production**:

```
         ┌ backend-test, quality-api, build-api ┐
changes ─┤                                      ├─→ migrate ─→ deploy-api ─→ deploy-web
         └ frontend-test, quality-web, build-web ┘
```

`changes` runs `dorny/paths-filter` first and decides which half of the pipeline is relevant to the
commit. `apps/api/**` marks the API affected, `apps/web/**` marks the web app affected, and
`packages/shared/**`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc` and `.github/**` mark both —
shared code and workspace-wide config can break either app. A commit matching none of them (docs, for
instance) skips every job, including the deploys.

**On `main`, each app diffs against the commit production last deployed, not against the previous
commit.** The `Find the commit production runs` step reads the newest `success` deployment of
`production-api` and `production-web` from the Deployments API and hands each SHA to its own
`paths-filter` step as `base`. A per-commit diff never retried a failed deploy: on 2026-10-24 a red
`Build web` skipped the API deploy, the next two commits touched only `apps/web`, and production
served a web app calling an API route that had never shipped. Now any later run on `main`, even a
docs-only one, migrates and redeploys whichever app is still behind. With no successful deployment
among the newest 30 the step leaves the base empty and the diff falls back to the previous commit;
an API error fails the job instead.

The base is the last deploy **CI recorded** in the Deployments tab. A Vercel-dashboard promotion or
a hand `vercel deploy` (both under Rollback, section 6) leaves no record, so CI still treats the
previous CI deploy as what production runs.

| Git event | What happens |
|---|---|
| Push to `main` touching `apps/api` | API test, lint, build, then the database migration, then API deploy only |
| Push to `main` touching `apps/web` | Web test, lint, build, then web deploy only |
| Push to `main` touching shared code or workspace config | The whole pipeline, both deploys |
| Push to `main` touching only docs | Nothing runs, unless an app is still behind from a failed run; then that app's pipeline runs |
| Open/update a pull request | Tests only — the deploy jobs are gated on `github.ref` |
| Any test job fails | The migration and both deploy jobs are skipped; production keeps the previous build **and its schema**; on `main`, `deploy-alert` also opens an issue |

**A red run on `main` opens an issue.** The `Alert on a failed deploy` job runs after every push to
`main`. When any test, build, migrate or deploy job failed or was cancelled, it opens the issue
*Production deploy failed on main*, assigned to the repository owner so GitHub notifies them, or
comments on it when it is already open. The next fully green run of `main`'s head closes it. A
green re-run of an older run does not: it deployed that older commit over production. To recover,
re-run the newest run on `main` or push a fix. SonarQube and the tooling check are left out:
neither gates a deploy.

Three things make the gate real:

- **`needs` plus an explicit result check is the gate.** Path filtering means a dependency can be
  skipped legitimately, and a skipped dependency would cascade into skipping the deploy. So both
  deploy jobs run with `always()` and assert `!contains(needs.*.result, 'failure')` and the same for
  `'cancelled'` — they still refuse to run when any test job is red, but tolerate ones that never
  needed to run.
- **API before web** is a `needs` edge, not a coincidence: web calls the API, so the API contract has
  to be live first. When only the web app changed, `deploy-api` is skipped and web deploys alone —
  the edge orders the two deploys, it does not require both.
- **`vercel deploy` blocks until the build finishes** and exits non-zero if it fails, so a broken API
  build also stops the web deploy.

The workflow deploys with `npx vercel deploy --prod`, uploading the source and letting Vercel build
it — deliberately **not** `vercel build --prebuilt`. Variables marked Sensitive cannot be read back
by `vercel pull`, so building inside Actions would bake empty values into the bundle. Building on
Vercel is also exactly what the git integration used to do, which keeps the two paths identical.

Authentication is `secrets.VERCEL_TOKEN`. The org and project IDs sit in plain `env:` at the top of
the workflow: they are identifiers, not credentials, and they are useless without the token.

Deploying by hand still works and is the way to ship without a commit — or when Actions is down:

```bash
# from the repo root, not from apps/*
vercel deploy --prod --yes --project guild-manager-api --scope <team>
vercel deploy --prod --yes --project mmgh-nth --scope <team>
```

Note that a hand deploy **bypasses the tests**. It is a break-glass tool, not the normal path.

### The Deployments tab, and why it was empty

`vercel deploy` authenticates with `VERCEL_TOKEN` and talks only to Vercel — it has no GitHub context
and creates no deployment record. So when the git integration was switched off on 2026-08-16, GitHub's
**Deployments** tab stopped recording real deploys and stayed stale for two weeks while production kept
shipping normally. The tab was misleading, not broken.

It did not go completely silent: a project still connected to the repository keeps writing one
`vercel[bot]` record per push, `inactive` and described `Skipped - Not affected`, because Vercel
registers the deployment before `deploymentEnabled` turns it down. Those are the empty rows, not
deploys — see [The repository connection, and the four environments](#the-repository-connection-and-the-four-environments).

Both deploy jobs therefore declare an `environment`, which is GitHub's own way of recording a
deployment — no extra API call, no third-party action:

```yaml
deploy-api:
  environment:
    name: production-api
    url: https://guild-manager-api.vercel.app
```

Each run now writes an entry against the real commit, and the environment page carries the deploy
history and the live URL.

**This is visibility, not a safety gate.** An environment only becomes a gate once protection rules are
configured on it (required reviewers, a wait timer, branch restrictions) in Settings → Environments.
None are set, so deploys still run unattended. Turning on required reviewers would make every push to
`main` wait for a human — a deliberate choice, not a default.

### The repository connection, and the four environments

GitHub's **Environments** page lists four, from two different sources:

| Environment | Written by | What it means |
| --- | --- | --- |
| `production-api`, `production-web` | this workflow | A real deploy, one entry per run against the real commit |
| `Preview – mmgh-nth`, `Production – mmgh-nth` | `vercel[bot]` | Nothing. Every record is `inactive`, described `Skipped - Not affected` |

They are not duplicates of each other, and nothing deploys twice. `deploymentEnabled: false` stops a git
event from *building*, but it does not stop Vercel's GitHub App from touching the repository: while a
project is connected, every push makes `vercel[bot]` open a deployment it immediately skips, and GitHub
auto-creates an environment per target beside the ones the workflow declares.

**The two projects differ.** The API project has its **Settings → Git** connection removed, which is why
no `… – guild-manager-api` environment exists. The **web project (`mmgh-nth`) is still connected** — that
is the whole source of the two extra rows. Removing its connection too is an open decision, not something
already done; deleting the environments without it does not hold, because GitHub recreates them on the
next push.

What removing it would cost: half the "no git deploys" policy moves into a dashboard nobody can review,
while `vercel.json` stays in git. Keep `deploymentEnabled` either way — it is the declarative rule and it
survives a project being reconnected by hand.

What it would not cost: `vercel deploy` authenticates with `VERCEL_TOKEN` and never consulted the
connection, so the workflow, the break-glass hand deploy, the build and runtime logs, and promoting an
older deployment are all unaffected. `vercel.json` is still read — it travels with the source the CLI
uploads. The one thing worth checking first is whether a CLI deploy still shows its commit in the Vercel
dashboard; the already-disconnected API project answers that.

### Why pushes to `main` do not cancel each other

The `concurrency` block cancels superseded runs on every ref **except** `main`. Runs on `main` share
the group but a run in progress is not cancelled. Cancelling one mid-deploy would abandon a Vercel
build that keeps running with nobody watching its result.

They do not all queue, though: GitHub keeps one pending run per group, so a third quick push to
`main` replaces the second one before it starts. The replaced commit still ships, because the newer
run diffs each app against its last deploy (section 4).

### Each app installs only what it needs

Both `apps/*/vercel.json` override the install command:

```
pnpm install --frozen-lockfile --filter web --filter @guild/shared   # apps/web
pnpm install --frozen-lockfile --filter api --filter @guild/shared   # apps/api
```

For **web** the reason is scope. Without the override Vercel installs all three workspace projects,
which runs the `postinstall` of `apps/api` — `prisma generate` — inside the **web** build, where
`DATABASE_URL` does not exist. That failed the build during setup.

For **api** the reason is pnpm 12, below: a project that brings its own install command never sees
the flag Vercel would otherwise append. The filter itself is not load-bearing here — the api build
wants its own `postinstall` — but it keeps the two projects symmetrical and skips installing web.

`@guild/shared` is named explicitly because the filter is `--filter web`, not `--filter web...` —
the dependency is declared (`"@guild/shared": "workspace:*"`), but that plain filter does not follow
it. Its `prepare` script runs `tsc`, so this install is also what produces the `dist` the `exports`
map points at. `zod` resolves out of `packages/shared/node_modules`.

### pnpm 12 on Vercel needs corepack, and its own install command

Two separate things break a Vercel build once `packageManager` says `pnpm@12`. Both were hit on
2026-08-31 upgrading from pnpm 10, and the deploy job is the only place they surface — it is the one
part of the pipeline that does not run on pull requests.

- **The pnpm binary never gets installed.** pnpm 12 ships `bin/pnpm` as a placeholder *text file*
  that its `preinstall` (`node install.js`) overwrites with the platform's native binary. Vercel's
  default path installs the pinned pnpm with lifecycle scripts off, so the placeholder survives and
  running it as a shell script dies with ``syntax error near unexpected token `)'``. The fix is
  **`ENABLE_EXPERIMENTAL_COREPACK=1`** as a plain (not Sensitive) environment variable on **both**
  Vercel projects. Corepack runs no lifecycle scripts either, but it enters through `bin/pnpm.mjs`
  instead of the placeholder, so it needs no swap.
- **Vercel's default install passes `--unsafe-perm`.** pnpm 10 still tolerated the legacy npm flag;
  pnpm 12's rewritten CLI rejects it — `error: unexpected argument '--unsafe-perm' found`. A project
  that sets its own `installCommand` runs exactly that string and never receives the flag, which is
  why `apps/web` was unaffected and `apps/api` needed one of its own.

### Why there are no preview deployments

Both apps carry a `vercel.json` setting `git.deploymentEnabled` to `{"**": false}` — no branch, not
even `main`, deploys on a git event. That is what hands the trigger to GitHub Actions; leaving `main`
enabled would deploy twice per push, once ungated by the tests. Whether a project is still *connected* to
the repository is a separate switch with separate consequences — see
[The repository connection, and the four environments](#the-repository-connection-and-the-four-environments).

`deploymentEnabled` governs git events only. CLI deploys — from the workflow or by hand — are
unaffected, which is why the pipeline still works with everything set to `false`.

> Do not switch this to `ignoreCommand`. An attempt with `[ "$VERCEL_ENV" != "production" ]`
> **cancelled the production deploy too**, so pushing to `main` shipped nothing. `deploymentEnabled`
> is declarative, and its failure mode is a branch deploying when it should not — rather than `main`
> silently never deploying.

Beyond the double-deploy problem, previews are off because neither app can build outside Production:

- `apps/api` — its variables are scoped to Production, and `validateEnv` fails fast at boot, so a
  preview would build and then crash. Fixing that means pointing previews at the real database or
  standing up a second one.
- `apps/web` — `next build` needs `AUTH_SECRET`, also Production-only. Giving previews a copy would
  spread the JWT signing key into another environment scope.

`WEB_PREVIEW_PROJECT` (section 3) stays in the CORS config regardless: it costs nothing and it is
what makes web previews work the day one of these decisions is revisited.

Two ordering rules:

- Run any pending migrations (section 5) **before** the new build takes traffic.
- `NEXT_PUBLIC_API_URL` is inlined at build time, so changing it requires a **redeploy of the web
  app**, not a restart.

The web/api domain dependency is circular — web needs the API domain to build, the API needs the web
domain for CORS. Break it by hand: deploy one, read its domain, fill it in for the other, redeploy.

### Two constraints Vercel's NestJS build imposes on `apps/api`

Both were discovered the hard way on 2026-08-16, and both are permanent: Vercel compiles the
TypeScript itself, per file, next to the sources, then traces the emitted `require` calls. It does
not use our webpack `dist/main.js`, and a `"main"` field in `package.json` is ignored.

- **No `paths` aliases.** Vercel does not rewrite `tsconfig` path mappings, so an alias like `@/…`
  survives into the emitted JavaScript and fails at runtime with `Cannot find module '@/config'`.
  `apps/api` therefore uses **relative imports only** — do not reintroduce the alias.
- **No raw TypeScript across package boundaries.** Vercel deletes the `.ts` files after compiling,
  so an `exports` map pointing a runtime condition at a `.ts` file resolves to a file that no longer
  exists. This is why `packages/shared` is built to `dist` (section 2).

### Verifying a deploy

1. `GET /api/health` returns `db: "up"`.
2. CORS actually works from the real web origin:
   ```bash
   curl -si -H "Origin: https://mmgh-nth.vercel.app" \
     https://guild-manager-api.vercel.app/api/battle-sessions/weeks | grep -i allow-origin
   ```
3. The deployed bundle really carries the API URL — this is what catches the `[SENSITIVE]` trap from
   section 3:
   ```bash
   curl -s https://mmgh-nth.vercel.app/ \
     | grep -o '/_next/static/chunks/[a-zA-Z0-9_./-]*\.js' | sort -u \
     | while read c; do curl -s "https://mmgh-nth.vercel.app$c"; done \
     | grep -o 'await fetch(`[^`]*`'
   ```
   Expected: ``await fetch(`https://guild-manager-api.vercel.app/api${e}` ``.
4. Log in from the real web domain and open an admin route (`/thiet-lap`) — not being bounced to the
   home page proves `AUTH_SECRET` matches on both sides.

## 5. Production database (Supabase)

Supabase here is just **a hosted Postgres**: no `@supabase/supabase-js`, no PostgREST, no Supabase
Auth/Storage/Realtime. The full reasoning, including the wrong turns taken during design, is in the
[database hosting spec](archive/specs/2026-08-02-supabase-hosting-design.md).

### Choosing the connection type

| | Chosen | Why |
|---|---|---|
| Direct (`db.<ref>…:5432`) | ❌ | IPv6 only unless you pay for the IPv4 add-on |
| Transaction pooler (`:6543`) | ❌ | Meant for short-lived clients; loses prepared statements and advisory locks |
| **Session pooler (`:5432`)** | ✅ | The API keeps an open pool and reuses it across requests |

This held when `apps/api` was a long-lived process, and it still holds on Vercel. Transaction pooling
exists for **many short-lived clients** — one process per request, no pool to reuse. Fluid compute
breaks exactly that premise: the instance is not torn down, so the pool survives. The cost of the
transaction pooler, meanwhile, is unchanged.

Switch to the transaction pooler (with `?pgbouncer=true`) **only if** the connection count actually
climbs — measured, not guessed.

> **Known risk, not yet hit:** Supabase discussion #40671 reports client connections creeping up on
> Supavisor when Vercel Fluid is combined with `attachDatabasePool`. If connections climb, look here
> first.

### Two variables, two roles

Prisma 7 dropped `directUrl`, but the split still works because `prisma.config.ts` is **read by the
CLI only**, while `PrismaService` reads `DATABASE_URL` through `ConfigService`:

- `DATABASE_URL` → runtime.
- `DIRECT_DATABASE_URL` → `pnpm migrate:prod` and `db:seed`. Currently the same value as
  `DATABASE_URL`.

`DIRECT_DATABASE_URL` must carry `?connect_timeout=30`: the Prisma CLI gives up after 5 seconds by
default, while a cold connection from Vietnam to the Tokyo region measured 3.7–9.5 seconds. Without
it, `prisma migrate status` intermittently fails with `P1001`. The runtime is unaffected because
`@prisma/adapter-pg` does not use such a short timeout.

> **Do not** write scripts like `DATABASE_URL=$DIRECT_DATABASE_URL prisma migrate deploy`: the shell
> expands the variable before `dotenv` runs, and `dotenv` will not overwrite an existing variable
> even when it is empty — so the migration runs against an empty connection string.

### Running migrations

```bash
cd apps/api
pnpm migrate:prod:status   # how many migrations production is behind
pnpm migrate:prod          # prisma migrate deploy against the real database
```

Both commands set `PRISMA_ENV_FILE=.env.production`, so they read `.env.production` **instead of**
`.env`. Any Prisma command accepts the same variable, including the seed:

```bash
PRISMA_ENV_FILE=.env.production pnpm db:seed             # roster → production
PRISMA_ENV_FILE=.env.production pnpm db:fix-deadlines    # one-off deadline cap migration
```

Without it, commands target local. Read the datasource printed at the top of the output to be sure
you are hitting the right one:

```
Datasource "db": … at "localhost:5432"                          ← local
Datasource "db": … at "aws-0-….pooler.supabase.com:5432"        ← production
```

The mechanism is `loadPrismaEnv()` in `prisma/load-env.ts`: it loads exactly one env file, named by
`PRISMA_ENV_FILE`, with `override: true`. The override is required because the Prisma CLI injects
`.env` before the config runs — without it the local variables win and the `:prod` commands quietly
target local. This is also why we do not write `DATABASE_URL=$DIRECT_DATABASE_URL prisma …` (see the
warning above).

Both `prisma.config.ts` and `prisma/seed.ts` call it. The seed needs its own call because the CLI
runs it in a **child process**, which does not inherit what the config loaded — that is why the seed
prints which env file it wrote to.

`migrate deploy` only applies migrations that already exist in the repo; it never generates one and
never prompts. New migrations are always created locally with `prisma:migrate` and committed — never
generated directly against the real database.

**CI applies migrations, not you.** The `migrate` job in [`ci.yml`](../.github/workflows/ci.yml) runs
`pnpm migrate:prod` after every test job is green and **before** `deploy-api`, so new code always meets
the new schema and never the other way round. The commands above stay the way to inspect production or
to recover when Actions is down.

Running it by hand used to be the only option, and it sat outside the pipeline's safety net: a deploy
that failed *after* a manual migration left production on the new schema with the old code still
serving. Ordering it inside the workflow is what closes that window.

The job needs `secrets.DIRECT_DATABASE_URL` — the same value as the variable in section 3, including
`?connect_timeout=30`. It writes that secret to `apps/api/.env.production` on the runner rather than
exporting it as a job variable, because `setup-workspace` copies `.env.example` to `.env` and
`loadPrismaEnv()` loads the chosen file with `override: true`: a file always beats an environment
variable here. `migrate:prod` then names that file through `PRISMA_ENV_FILE`, exactly as it does
locally. With no migration pending the job is a no-op, so it is safe on every commit touching
`apps/api`.

Seeding is safely re-runnable and is the intended way to load the roster into production. It matches
on name, so existing characters keep their ids (and their attendance records), and it never deletes
anyone — see [`development.md`](development.md) for the file it reads.

### The Data API is blocked

Supabase exposes the `public` schema through the Data API and grants `anon`/`authenticated` full
access by default — the anon key is public by design, which means full read/write access bypassing
`JwtAuthGuard`. Worse, default privileges re-grant that access to **every table created later**, so a
one-off `REVOKE` does not hold.

Migration `20260802185500_chan_data_api_truy_cap_bang` enables RLS (no policies = deny everything),
revokes the existing grants and sets `ALTER DEFAULT PRIVILEGES` for future tables. The app is
unaffected because the `postgres` role has `rolbypassrls`.

`ALTER DEFAULT PRIVILEGES` carries the **revoke** to later tables, but it does not enable RLS on them
— that stays per-table and must be done by hand. `20260825071500_bat_rls_cho_bang_moi` catches up the
three tables created since (`AuthExchange`, `FormationMatch`, `FormationSlot`); `AuthExchange` is the
one that matters most, because it holds live single-use login codes and reading one inside its 60s
TTL is enough to take over a session. `20260925004158_enable_rls_on_tactics` does the same for
`Tactic` and `TacticTokenPreset`, which shipped without it. **Every new table needs its own
`ENABLE ROW LEVEL SECURITY` line in the migration that creates it**, and
`src/__tests__/migration-rls.spec.ts` fails CI when one is missing.

After adding any new table, re-check both layers:

```sql
-- Layer 1: no grants. An empty result is correct.
select grantee, table_name from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated');

-- Layer 2: RLS on. Every row must read `t` except `_prisma_migrations`.
select relname, relrowsecurity from pg_class
where relkind = 'r' and relnamespace = 'public'::regnamespace order by relname;
```

**Still open:** turn the Data API off entirely in the dashboard
(Settings → API) — RLS already blocks it, but disabling what you do not use is better.

### Free-tier limits

- **500 MB of database.** The guild's real data (keeping four weeks) is estimated under 150 KB —
  storage is not a concern, so do not use it to justify any design decision.
- **The project is paused after ~7 days without a query.** If the guild goes quiet for a while, the
  next visit will fail to connect until someone restores it manually in the dashboard. This is known,
  **accepted** behaviour, not a broken app.

## 6. Operations

### What protects `main`

A **repository ruleset** named `main protection`, not the older branch protection UI. Read it with
`gh api repos/minhhuy1201/guild-manager/rulesets`, and note that
`gh api repos/.../rules/branches/main` shows **ruleset rules only** — a legacy branch protection
rule does not appear there, so during any migration between the two, both endpoints have to be read.

| Rule | What it does |
|---|---|
| Restrict deletions, block force pushes | `main` cannot be deleted or rewritten |
| Require a pull request | No direct push. 0 approvals required — a solo repository cannot self-approve, and a rule that always needs a bypass teaches the habit of bypassing |
| Require conversation resolution | Every review thread answered before merge |
| Require status checks (10) | The eight from CI (including `Guild isolation test`, the real-PostgreSQL suite, which joins the required checks with this change), plus `Dependency review` and `Trivy scan`. Branches must be up to date with `main` first |
| **Require code scanning results** | `CodeQL` and `Trivy`, security alerts at `all`, other alerts at `errors`. This is the rule branch protection had no equivalent for |
| Require signed commits | SSH signing; GitHub signs its own squash/rebase commits |
| Require linear history | Merge commits are refused, so `squash` and `rebase` are the only methods offered |

**Bypass: `Repository admin` (`actor_id` 5), mode `always`.** Every rule above is therefore advisory
for the maintainer. That is a deliberate escape hatch for a one-person repository, and it is also
the reason the approval count is 0: if routine work needed a bypass, the bypass would stop being
exceptional, and the code scanning rule would get waved through with everything else.

**Two names that are easy to confuse.** The status check is `Trivy scan` — a job in
[`security.yml`](../.github/workflows/security.yml), green whenever the scan finishes without a
`CRITICAL`. The code scanning tool is `Trivy` — the `runs[].tool.driver.name` in the uploaded SARIF,
which the code scanning rule reads. They gate on different things: the first asks whether the
scanner ran, the second asks what it found. A scanner that dies produces no alerts, which is
indistinguishable from a clean scan, so both rules are needed.

**Alerts dismissed rather than fixed** are recorded in the Security tab with a reason, never in a
`.trivyignore`. `DS-0026` (no `HEALTHCHECK` in `docker/Dockerfile.dev`) is dismissed as *won't fix*:
that container is local development only and never runs in production. A dismissal is visible and
reversible; a file nobody re-reads is neither.

### Automated dependency and security checks

Eight things run on their own. None of them can deploy or touch `main`, so the worst any of them
does is open a PR, write to a Dependabot branch, raise an alert or fail a pull request.

| What | Where it lives | What it does |
|---|---|---|
| Dependabot version updates | [`.github/dependabot.yml`](../.github/dependabot.yml) | Weekly PRs for `apps/api`, `apps/web`, `packages/shared` and the GitHub Actions the workflows use. Minor and patch bumps are grouped into one PR per package; majors come one at a time, because those are the ones worth reading. |
| Dependabot security updates | Repository setting | Out-of-band PRs for advisories, ignoring the weekly schedule. Enabled together with vulnerability alerts. |
| Dependabot lockfile sync | [`.github/workflows/dependabot-lockfile.yml`](../.github/workflows/dependabot-lockfile.yml) | Resolves `pnpm-lock.yaml` against the manifests Dependabot just bumped and commits it back onto the PR branch. Dependabot cannot do this itself here, and without it every Dependabot PR fails CI at `pnpm install --frozen-lockfile`. Details below. |
| CodeQL | [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml) | Static analysis on every PR and push to `main`, plus weekly. Follows data across the repo, which is a different question from `pnpm lint` — ESLint reads one file at a time. Findings land in the Security tab. |
| Dependency review | [`.github/workflows/security.yml`](../.github/workflows/security.yml) | Reads the lockfile diff of a pull request and fails it when a dependency arrives carrying a `high` or worse advisory. Dependabot covers the same advisories, but only once the dependency is already on `main` — this is the gate in front of it. |
| Trivy | [`.github/workflows/security.yml`](../.github/workflows/security.yml) | One filesystem scan on every PR and push to `main`, plus weekly, running three scanners: `vuln` over `pnpm-lock.yaml`, `secret` over the whole tree, and `misconfig` over `docker/Dockerfile.dev` — the last is the one nothing else here reads. **Every** severity lands in the Security tab; only `CRITICAL` fails the job, and a vulnerability with no released fix is skipped because a PR cannot act on it. Two traps below. |
| SonarQube Cloud | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | The `SonarQube` job on every PR and push to `main`. Asks what nothing else here asks: how much of the **new** code is covered by tests, what is duplicated, what smells are accumulating. ESLint reads one file at a time and only knows the rules that are switched on; CodeQL only cares about security. Coverage comes from `test:cov` in both apps as lcov. The job waits for the quality gate and goes red when it fails, which is what makes it a gate rather than a dashboard. Its own trap is below. |
| Secret scanning + push protection | Repository setting | Blocks a push that carries a recognised credential, instead of reporting it after the fact. This is the automated half of the rule in the root `CLAUDE.md`: never commit credentials. |

All of those services are free because the repository is **public** — SonarQube Cloud's free plan scans public projects with no line limit. Making it private would take CodeQL, secret
scanning and dependency review with it unless GitHub Advanced Security is bought; Trivy is open
source and would keep running.

**Two traps in the Trivy step, both of which have already cost a wrong conclusion.**

1. *The Trivy binary version is pinned in the workflow*, not left to the action's default. That
   default lags far enough behind to read this workspace's `pnpm-lock.yaml` and find nothing, which
   is exactly what shipped first. **Dependabot bumps the `uses:` ref but never a `with:` input**, so
   the pin goes stale silently — check it whenever the action itself moves.
2. *The SARIF pass passes no `severity`, deliberately.* The action's entrypoint runs
   `unset TRIVY_SEVERITY` whenever the format is sarif, so the input is inert there and the report
   always carries every severity. Keeping it that way is also correct: GitHub re-derives its own
   severity from the CVSS score rather than reusing Trivy's label, so filtering on Trivy's scale
   before upload filters on the wrong scale. Let everything reach the Security tab and let a branch
   ruleset's code scanning threshold decide what blocks a merge — that decision can then change
   without re-scanning. The second pass (`format: table`) does honour `severity`, and is the only
   place the input does anything.

### Why Dependabot cannot update the lockfile, and what commits it instead

`pnpm-lock.yaml` is a single file at the repository root, shared by all four workspace projects, but
the npm updater in [`dependabot.yml`](../.github/dependabot.yml) is pointed at `/apps/api`,
`/apps/web` and `/packages/shared`. Dependabot looks for a lockfile **in the directory it was
configured with**, finds none there, and opens a PR that changes `package.json` alone. Every CI job
then dies in the first ten seconds:

```
Error: ERR_PNPM_OUTDATED_LOCKFILE
  specifiers in the lockfile don't match specifiers in package.json
```

Every Dependabot PR merged before this workflow existed (#8, #12, #33, #84, #131) carries a hand-written
follow-up commit regenerating the lockfile. This is structural, not a flake.

Pointing the updater at `directory: /` would let Dependabot resolve the lockfile itself, and was
rejected: a single block cannot carry the `eslint` ignore that must apply to `apps/web` and must not
reach `apps/api` — the reasoning is in `dependabot.yml` and is worth more than the automation.

So [`dependabot-lockfile.yml`](../.github/workflows/dependabot-lockfile.yml) runs
`pnpm install --lockfile-only` on Dependabot PRs and commits the result back. Three constraints
shape it, and each one is a wrong turn already taken by someone:

1. **The commit cannot go out over `GITHUB_TOKEN`.** A workflow run triggered by Dependabot always
   gets a read-only token, whatever `permissions:` claims. It needs its own credential.
2. **The credential must be a *Dependabot* secret, not an Actions secret.** Runs triggered by
   Dependabot read `secrets.*` from the Dependabot store; an Actions secret of the same name is
   invisible there and the step fails with an empty token.
3. **The commit goes through the GraphQL API rather than `git push` — but not for the reason it
   looks like.** `main protection` is scoped to `~DEFAULT_BRANCH`, so *none* of its rules, signed
   commits included, reach a `dependabot/*` branch; that is also why Dependabot can push there
   without a PR of its own. A `git push` would be accepted. `createCommitOnBranch` is preferred
   because it needs no git identity or credential helper on the runner for a single file, and
   because GitHub signs what it creates, so the branch does not carry one unsigned commit among
   signed ones. Its `expectedHeadOid` is a compare-and-set that keeps a Dependabot force-push
   mid-run from landing a lockfile on top of a different manifest.

**Setup, once.** Create a fine-grained PAT scoped to this repository with `Contents: read and write`,
then store it under *Settings → Secrets and variables → **Dependabot*** as
`DEPENDABOT_LOCKFILE_TOKEN`. A PAT rather than `GITHUB_TOKEN` also has a second, necessary effect:
a commit authored by `GITHUB_TOKEN` does not start a new workflow run, so the PR's required checks
would sit unreported on the new head SHA and the PR would stay blocked. A PAT commit re-runs CI.

**This job is deliberately not a required status check.** It is skipped on every human PR, and a
required check that never reports blocks the merge instead of guarding it. It also stays off
`setup-workspace`, whose install step is `--frozen-lockfile` — the very failure it exists to repair.

### Setting up SonarQube Cloud, and the toggle that breaks it

The repository side is committed: [`sonar-project.properties`](../sonar-project.properties) holds
the source, test and coverage paths, and the `SonarQube` job in
[`ci.yml`](../.github/workflows/ci.yml) runs the scan with `-Dsonar.qualitygate.wait=true`. The
other half lives in Sonar's web UI and in repository settings, and has to be done in this order:

1. Sign in to sonarcloud.io with GitHub, create the organization from the `minhhuy1201` account, on
   the **Free** plan.
2. Import `minhhuy1201/guild-manager` as a single project — one Sonar project covers the monorepo,
   because binding several projects to one repository is a paid feature and two dashboards buy
   nothing here. Check the `sonar.organization` and `sonar.projectKey` Sonar assigns against
   `sonar-project.properties`.
3. **Administration → Analysis Method → switch Automatic Analysis OFF.**
4. Create a token (My Account → Security) and add it as the `SONAR_TOKEN` repository secret.
5. Set the New Code definition. Every "on New Code" condition in the quality gate is measured
   against it, so the gate means whatever this setting says it means.
6. Only once the job has gone green once, add `SonarQube` to the required status checks in the
   `main protection` ruleset. Requiring a check that has never passed locks every pull request.

**Step 3 is the one that costs an afternoon.** SonarQube Cloud enables *Automatic Analysis* by
default for GitHub repositories: it clones and scans on its own, without CI. It cannot read coverage
reports, and while it is on, **every** SonarScanner run from CI fails — with a message that does not
point at a toggle in a web UI. Automatic analysis and CI-based analysis are mutually exclusive, and
this repository needs the CI one, because coverage is the whole point.

**The quality gate is the default *Sonar way*, unchanged.** It requires 80% coverage on new code,
so a pull request that adds untested code goes red. That is the intended behaviour, not an accident
of the defaults: a gate that only counted issues would pass silently on code nothing tests. Changing
a threshold is done in the Sonar UI, and the reason belongs in this section when it happens.

**A coverage path that does not exist is not an error.** The scanner reports 0% and carries on, so
`sonar.javascript.lcov.reportPaths` is worth re-reading whenever a test runner's output directory
moves. Jest's `coverageDirectory` in `apps/api` is relative to its `rootDir` (`src`), which is why
the path is `apps/api/coverage/lcov.info` and not `coverage/lcov.info`.

**Neither is a path *inside* the report that does not resolve** — the same silent 0%, one log line
deeper: `Could not resolve N file paths`. Each runner writes lcov entries relative to its own app
directory while the scanner resolves them against the repository root, so both reporters are
configured with `projectRoot: "../.."` — Jest in `apps/api/package.json`, Vitest in
`apps/web/vitest.config.ts`. An entry in the report reads `apps/web/app/diem-danh/page.tsx`, and checking that
is the fastest way to tell a real 0% from a broken one.

**`Could not resolve N file paths` is the line to read after every change to these patterns.** It
is a `WARN`, the analysis stays green, and each unresolved path is a file whose coverage was thrown
away. It is how `apps/api/src/config/app.config.ts` was caught being excluded by a `**/*.config.*`
pattern meant for tooling, and how the generated Prisma client was caught sitting in the Jest report
while being git-ignored — the report should not describe it either, so
`coveragePathIgnorePatterns` drops it. The expected value of N is 0.

**Keep the scan action current, and let Dependabot do it.** `SonarSource/sonarqube-scan-action`
pinned at `v4.1.0` fails this repository twice over: two `high` advisories on the action itself
(`GHSA-f79p-9c5r-xg88`, `GHSA-5xq9-5g24-4g6f`, patched in `5.3.1` and `6.0.0`) make `Dependency
review` red, and it calls `actions/cache@v4.0.2`, a version GitHub no longer serves — which kills the
job in "Set up job", before a single step of ours runs. The pin is `v8.2.2`; the `github-actions`
ecosystem in `.github/dependabot.yml` is what keeps it from ageing back into the same hole.

**The `SonarQube` job does not gate deploys.** It is not in `needs` for `migrate`, `deploy-api` or
`deploy-web` — the same shape as Trivy and CodeQL, which gate the merge into `main` from another
workflow and leave the deployment chain alone. A commit that is already on `main` has passed the
gate.

**Why Trivy on top of Dependabot.** Its `vuln` scanner genuinely overlaps — that is deliberate, so
one Security tab holds everything rather than dependency findings living somewhere else. The part
that does not overlap is `misconfig` and `secret` over files no other tool here opens.

A Dependabot PR is an ordinary PR: `main` is protected, so the same ten required checks must pass
before it can be merged. Nothing reaches production without going through the pipeline in section 4.

**Why there is a root `package.json`.** Security updates do not read the `directories` list in
`dependabot.yml` — they target the manifest path recorded on the alert, which for a pnpm workspace is
always the root `pnpm-lock.yaml`. With no manifest beside that lockfile every security job failed with
`dependency_file_not_found: /package.json not found`, so none of the 30 open advisories could ever
produce a PR. The root manifest is `private`, carries no dependencies and no scripts, and adds one
empty importer (`.: {}`) to the lockfile. It is a marker for the updater, not a package.

**A dependency update that touches `apps/api` runs the migration job on merge.** That job is a no-op
when nothing is pending, so this is safe — but it is the reason a lockfile bump is not "just" a
lockfile bump.

### The attendance reminder cron

`apps/api/vercel.json` declares `GET /api/cron/attendance-reminder` on `0 2 * * *` — that is **UTC**,
so 09:00 Vietnam time. Vercel attaches `Authorization: Bearer $CRON_SECRET` to the call by itself once
the variable exists, and a missing one stops the API booting — so there is no state where the cron
fires against an unguarded endpoint.

- Cron runs **on the production deployment only**. Previews have none, and neither does local.
- The Hobby plan only guarantees the **hour**, not the minute — in practice somewhere in 09:00–09:59
  Vietnam time. The job's rule compares Vietnam calendar dates only, so the whole window gives the
  same answer.
- Last run: Vercel → the api project → Cron Jobs.
- The reminder is posted in each Guild's "Bang chiến" channel and pings the members still missing an
  answer. **Before merging** the PR that ships this, pick that channel for each Guild (`/thiet-lap`,
  tab "Bang hội") and give the bot View Channel, Send Messages and Embed Links there.
- **Before merging** the PR that ships the reminder, pick each Guild's "Cảnh báo admin" channel in the
  same tab. A run that fails, or has no "Bang chiến" channel to post in, is reported
  to `ADMIN_ALERT`; without it the report only reaches the log and Vercel.
- **After the deploy**, run `pnpm --filter api discord:register`: `/nhac-diem-danh` has its
  deferred reply. Until then Discord shows the old command shapes.
- After deploying the cat race (`GENERAL_NOTI`), pick each Guild's "Thông báo chung" channel in the
  same tab: it receives the draw summaries. Without it "Đăng tổng kết lên Discord" answers 409
  and posts nothing. No migration: `BotChannel.purpose` is a plain string.
- No need to wait for the next morning to check: `/nhac-diem-danh` calls exactly the same function.
  Its `pham-vi` option defaults to `today`, the cron's own rule; `week` reaches every open deadline
  of the week instead. After changing a command's options, run `pnpm --filter api discord:register`
  by hand so Discord shows them.
- The job **deliberately has no duplicate protection**. If Vercel fires twice each member is pinged
  twice; one extra ping is cheaper than maintaining a "sent today" state table.

### The POV command and channel

The POV feature ([spec](specs/pov.md)) adds the `/pov` command and a `POV` channel purpose. Its
migration ships in the same PR and CI applies it on merge, like any `apps/api` change; nothing is
run by hand against the database.

- **After the deploy**, run `pnpm --filter api discord:register` (with `DISCORD_ENV_FILE=.env.production`
  for production, as above). That registers `/pov`. Until then Discord has no `/pov` command.
- Pick each Guild's "POV" channel in `/thiet-lap`, tab "Bang hội". Until then a
  submission is still saved, but the member is told the POV channel is not configured and nothing is
  posted. The member is not told to submit again, and the saved POV is not posted later.
- **Optional:** restrict `/pov` to the POV channel under Server Settings > Integrations > Manage (Discord
  command permissions per channel). Without it `/pov` works in any channel.

### The Federation's Discord bot

The bot acts per Guild ([spec](specs/federation.md)): a command runs in the Guild of whoever typed
it, and the cron walks every Guild.

- **After the deploy**, run `pnpm --filter api discord:register` (with
  `DISCORD_ENV_FILE=.env.production`, as above). No command takes a Guild option: it runs in the
  Guild of whoever typed it, except that an Admin's `/diem-danh-ho` and `/chao-mung` follow the
  person named ([spec](specs/discord-command-options.md)). Until the register, Discord still shows
  the old options and the bot ignores the extra one; it also still lists the removed
  `/cau-hinh-kenh`, which only answers that channels are picked in the settings tab.
- The reminder cron posts each Guild's reminder about that Guild's battle days in that Guild's own
  "Bang chiến" channel, and reports a failed run or a missing channel to that Guild's own
  `ADMIN_ALERT` channel. **Before merging**, pick each Guild's "Bang chiến" channel, give the bot View
  Channel, Send Messages and Embed Links there, and pick each
  Guild's "Cảnh báo admin" channel (`/thiet-lap`, tab "Bang hội"); a Guild without an admin channel
  only logs a warning.
- The cron response body is now one outcome per Guild id, not a single outcome.

### Fewer Discord command options

No command asks for a Guild or a channel ([spec](specs/discord-command-options.md)): `/chao-mung`
takes only `nguoi` and works out the sect channel itself.

- **Right after the deploy**, run `DISCORD_ENV_FILE=.env.production pnpm --filter api discord:register`.
  Until then Discord still shows `bang` and `luu-phai`, and the bot ignores both.
- **Then** pick each Guild's class channels in `/thiet-lap`, tab "Bang hội". Until a sect has a
  channel, the welcome is still posted, only without the "Chat lưu phái" line.

### Health check

```bash
curl https://guild-manager-api.vercel.app/api/health
```

```json
{ "status": "ok", "uptime": 1234, "db": "up", "timestamp": "..." }
```

`status` stays `ok` even when the database is down — only `db` flips to `"down"`. Any monitoring
should read the `db` field, not just the HTTP status.

### Logs

Every response carries an `x-request-id` header, and `LoggingInterceptor` writes that same id into
the logs. If a user reports a problem with the id, the exact request can be traced.

Response format: success is `{ data }`; errors are
`{ statusCode, message, errors?, path, requestId, timestamp }`, with `message` already in Vietnamese
and safe to show directly in the UI.

### Rollback

There is no automatic rollback. In practice:

- **Code:** promote an earlier deployment from the Vercel dashboard (Deployments → ⋯ → Promote to
  Production), or check out the previous commit and run the `vercel deploy --prod` from section 4.
- **Migrations:** Prisma does not generate down-migrations. To go back, write a new migration that
  reverses the change. That is why destructive migrations (dropping a column, changing a type) need
  careful review before merging.
- **Data:** the free tier has its own backup limits; no restore procedure has been tested.

### Not in place yet

Recorded so nobody assumes otherwise: preview deployments (both projects build on `main` only), a
staging environment, verified backups, runtime monitoring/alerting (only a failed deploy alerts, see
section 4), application-level rate limiting.

The web Vercel project is still connected to the repository, so `vercel[bot]` keeps writing skipped
deployments and its two auto-created environments stay on the Environments page (section 4).

Migrations are *not* a gap any more: the `migrate` job runs them before `deploy-api` (section 5).
What is still missing there is a rehearsal — nothing applies a migration anywhere before production.

## See also

- [`architecture.md`](architecture.md) — system architecture
- [`development.md`](development.md) — running locally
- [`apps/api/README.md`](../apps/api/README.md) — backend details
- [database hosting spec](archive/specs/2026-08-02-supabase-hosting-design.md) — why the database is set up this way
- [Vercel deployment spec](archive/specs/2026-08-16-vercel-deployment-design.md) — why both apps run on Vercel
