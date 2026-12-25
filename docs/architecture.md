# Architecture

How Guild Manager is put together: the pieces, the rules that keep them apart, and — most
importantly — **where new behavior goes**.

This is the structural reference. It does not cover setup or operations:

- [`development.md`](development.md) — running locally, env vars, commands, troubleshooting
- [`production.md`](production.md) — build, deploy, the real database, operations
- `specs/` and `plans/` — the design spec and plan behind work in progress (why a thing is
  shaped that way); finished ones move to `archive/`
- `archive/` — finished specs and plans; history, not a source of truth
- [`../apps/api/docs/backend.md`](../apps/api/docs/backend.md) and
  [`../apps/web/docs/frontend.md`](../apps/web/docs/frontend.md) — the *reasoning* behind each app's
  layout. This file is binding; when the two disagree, those need fixing

## 1. The system

A guild plays a few matches a week. Members mark themselves "Có/Không" for each match before its
deadline; admins set the schedule, manage members, and build the roster for each match.

### 1.1 The pieces

```mermaid
graph LR
    Browser["Browser"]
    Discord["Discord"]
    Cron["Vercel Cron"]

    Web["apps/web · Next.js 16<br/>verifies the JWT"]
    Api["apps/api · NestJS 11<br/>signs the JWT"]
    Db[("PostgreSQL<br/>Supabase in production")]

    Browser -->|"page request"| Web
    Web -->|"HTTP · NEXT_PUBLIC_API_URL"| Api
    Discord -->|"interaction, Ed25519-signed"| Api
    Api -->|"bot replies, REST"| Discord
    Cron -->|"GET + CRON_SECRET"| Api
    Api -->|"@prisma/adapter-pg, pooled"| Db

    Web -. "one shared AUTH_SECRET" .- Api
```

Three properties everything else follows from:

- **The web app never touches the database.** It only calls the API through `NEXT_PUBLIC_API_URL`.
  Connection strings are a server-side secret; there are no `NEXT_PUBLIC_SUPABASE_*` variables.
- **Both apps share one `AUTH_SECRET`.** The API signs JWTs, the web app verifies them. If the values
  differ, the login itself succeeds and the cookies are written, but the web app can verify neither
  the access nor the refresh token - both are checked with its own secret - so **every** page, not
  just the admin ones, bounces you to the login page. Signing in again does the same thing, because
  the next token is signed with the same mismatched secret. `proxy.ts` tells a signature it does not
  recognise apart from an expiry and says so on the login page (`WEB_AUTH_ERROR.sessionInvalid`);
  before that it was a silent loop.
- **The API holds a pg pool and reuses it across requests.** That is why production uses a session
  pooler, not a transaction pooler — see [`production.md`](production.md) §5. In production it runs
  as a Vercel Function rather than a long-running process, and the constraint still holds because
  Fluid compute keeps the instance, and the pool, alive between invocations.

### 1.2 The stack

Every version below is the one in `package.json` today; the per-app detail lives in §3.1 and §4.1.

```mermaid
graph TB
    WEB["<b>apps/web</b> — browser + Node, on Vercel
    Next.js 16 App Router · React 19
    Tailwind CSS 4 · shadcn/ui on @base-ui/react
    TanStack Query — server state
    Zustand — UI state
    dnd-kit · recharts · Konva · next-themes · Vitest"]

    API["<b>apps/api</b> — one Vercel Function
    NestJS 11 on Express
    nestjs-zod — env + DTO validation
    @nestjs/jwt · Swagger at /docs
    Prisma 7 + @prisma/adapter-pg
    Jest"]

    SHARED["<b>packages/shared</b> — @guild/shared
    enums · schemas, Zod · lib, the Vietnam clock"]

    Db[("PostgreSQL")]

    WEB --> SHARED
    API --> SHARED
    API --> Db
```

`packages/shared` sits under **both** apps on purpose: it is the only place a shape that crosses the
network is declared, so the two sides cannot drift. §2 explains how it is built and why.

### 1.3 A request end to end

The browser never calls the API directly. A feature's request functions are **Server Actions**
(`"use server"`), because the access token lives in an httpOnly cookie that client JavaScript cannot
read — see §4.2.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant PX as proxy.ts
    participant SA as Server Action<br/>features/*/api
    participant AC as lib/api-client
    participant NP as NestJS pipeline
    participant SV as Service
    participant DB as Prisma → PostgreSQL

    B->>PX: GET /xep-team
    Note over PX: refreshes the token pair if the access<br/>token expired, then decideAccess:<br/>session required; the page checks<br/>the Capability via /auth/me
    PX-->>B: rendered page
    B->>SA: TanStack Query hook calls the action
    Note over SA: reads the httpOnly cookie,<br/>builds Authorization: Bearer
    SA->>AC: apiFetch
    AC->>NP: HTTP
    Note over NP: requestIdMiddleware → JwtAuthGuard →<br/>CapabilityGuard → ZodValidationPipe → controller
    NP->>SV: validated DTO
    SV->>DB: query
    DB-->>SV: rows
    SV-->>NP: a shape from @guild/shared/schemas
    NP-->>AC: { data } + x-request-id
    AC-->>SA: unwrapped data, or ApiError
    SA-->>B: cached by TanStack Query
```

Both halves of that pipeline have their own contract: §3.4 for the response envelope, the request id
and the logging split; §4.3 for the session.

## 2. Repository layout

pnpm workspace monorepo. Every command runs as `pnpm --filter <app> …` (filters: `api`, `web`,
`@guild/shared`). The root `package.json` holds no dependencies and no scripts — it exists only so
Dependabot's npm updater has a manifest to anchor `pnpm-lock.yaml` to; see
[`production.md`](production.md) §6.

```
guild-manager/
├── apps/
│   ├── api/        # NestJS 11 + Prisma 7 + PostgreSQL → http://localhost:3001/api
│   └── web/        # Next.js 16 App Router + Tailwind 4 + shadcn/ui → http://localhost:3000
├── packages/
│   ├── shared/     # Enums + Zod schemas shared by both apps (@guild/shared)
│   └── ci-triage/  # Dev tooling: classifies why a CI run went red (@guild/ci-triage)
├── docker/         # Dockerfile.dev and the initdb SQL behind docker-compose.yml
└── docs/           # This file, development, production, specs and plans
```

`docker-compose.yml` sits at the root because its `dev` profile runs all three parts together, with
the workspace bind-mounted for hot reload; without the profile it starts PostgreSQL alone, which is
what `pnpm --filter api db:up` does. Running the stack in Docker is a convenience, never a
requirement — nothing in the apps knows about it beyond `API_INTERNAL_URL`, the server-side API URL
the web container needs. See [`development.md`](development.md) §5.

### `packages/shared` — the contract

Typed from **TypeScript source** but executed from compiled JavaScript: the `exports` map points
`types` at the `.ts` files and the runtime condition at `dist/*.js`. The `prepare` script runs `tsc`,
so `pnpm install` produces `dist` and there is no build step to remember — but after editing the
package you do need to rebuild it (`pnpm --filter @guild/shared build`) before **either app** picks
the change up at runtime; types update immediately. Runtime cannot point at `.ts`, because Vercel deletes
the sources after compiling — see [`production.md`](production.md) §4.

| Import | Contents |
|---|---|
| `@guild/shared/enums` | `GuildClass`, `GuildRole`, `Capability`, `GrantableCommand`, `attendanceLabel(isPresent)` — the Vietnamese "Có"/"Không" label — and the tactic enums (`TACTIC_COLORS`, `TACTIC_STROKE_WIDTHS`, `TACTIC_TOKEN_SIZES`, `TACTIC_TOKEN_ICONS`) |
| `@guild/shared/schemas` | Zod schemas for attendance, auth, battle sessions, characters, formations, cat races, tactics (the scene document, plus `liftTacticScene` for older `schemaVersion`s) |
| `@guild/shared/lib` | The Vietnam clock (`vnWeekday`, `vnParts`, `shiftVnDate`, `atVnTime`), the deadline-cap rules both sides share, `can(actor, capability)` and `canRunCommand(actor, command)`, `safeRedirect` and `assertNever` |

The package is intentionally **not** `"type": "module"`: `apps/api` is CommonJS under `nodenext`,
which would force `.js` suffixes on relative imports, and Turbopack in `apps/web` cannot resolve
those.

The Zod schemas are the single definition of every request/response shape. The backend turns them
into DTOs (`createZodDto`), the frontend types its API functions from them. **A payload shape that
crosses the network belongs here, never duplicated on one side.**

Prisma's `GuildClass` enum must keep the same values as the shared enum.
`prisma/seed.ts` imports the shared enums directly, so drift is a compile error rather than a
runtime bug.

## 3. Backend (`apps/api`)

### 3.1 Stack

NestJS 11 on Express · Prisma 7 + PostgreSQL through the `@prisma/adapter-pg` driver adapter ·
Zod + `nestjs-zod` for env and DTO validation · `@nestjs/jwt` (access token 1 day, refresh token
1 week) · Swagger at `/docs`, disabled when `NODE_ENV=production`.

### 3.2 Layers

```
src/
├── common/           # cross-cutting only, no business logic
│   ├── assert-never.ts   # the exhaustiveness helper every discriminant switch ends in
│   ├── auth/         # read-bearer-token.ts — reading a JWT out of an Authorization header
│   ├── clock/        # Clock + SystemClock + ClockModule — the only source of "now"
│   ├── constants/    # REQUEST_ID_HEADER…
│   ├── decorators/   # current-user.decorator.ts, raw-response.decorator.ts
│   ├── dto/         # week-start-query.dto.ts — the `?weekStart=` every week-scoped GET takes
│   ├── filters/      # all-exceptions.filter.ts — one error shape for everything
│   ├── guards/       # jwt-auth.guard.ts, admin.guard.ts
│   ├── interceptors/ # logging (success path) + transform ({ data })
│   ├── middleware/   # request-id.middleware.ts — mints the id ahead of the guards
│   └── index.ts      # the barrel the rest of src/ imports common/ through
├── config/           # env.validation.ts (Zod, fail-fast at boot), app.config.ts, cors.ts,
│                  #   response-verification.ts
├── infrastructure/
│   └── prisma/       # PrismaService (@Global PrismaModule) + isHealthy()
├── modules/          # the business domain, one mini-app per folder
├── scripts/          # run by hand, never by the server — discord:register
├── app.module.ts
└── main.ts           # global pipe/filter/interceptor, CORS, Swagger, shutdown hooks
```

`common/clock` is the one part of `common/` that registers with DI: `ClockModule` provides `Clock`,
and **nothing outside that seam calls `new Date()`** to find out what "now" is. That is what makes
the week and deadline rules testable without freezing the system clock.

Allowed direction of imports:

```
modules/  ──►  infrastructure/  ──►  config/
    │                 │
    └─────────────────┴──►  common/
```

- `common/` and `config/` never import from `modules/` or `infrastructure/` — enforced by ESLint
  (`no-restricted-imports`, which bans whole directories).
- A module exposes its code through one `<domain>.public.ts` file; another module imports that, or
  the `*.module` file for DI registration, never anything else inside — enforced by ESLint
  (`eslint-plugin-boundaries`).
- Request flow is **Controller → Service → (Repository) → Prisma**. Controllers never touch Prisma.
- Services hold the business logic. DTOs only validate input. Never return a Prisma model from a
  controller — map it to the response shape from `@guild/shared/schemas`.
- Don't create `guards/`, `decorators/` or a repository speculatively. Add them when a second caller
  actually appears.

`apps/api` has **no path aliases at all**: internal imports are relative (`../../config`). The `@/…`
alias it used to have was removed on 2026-08-16 because Vercel does not rewrite `tsconfig` `paths`
and the alias survived into the emitted JavaScript — see [`production.md`](production.md) §4. Do not
reintroduce it. Shared code is imported by real package name (`@guild/shared/*`).

The module boundary is checked on **resolved paths**, not on import strings: each folder under
`src/modules/` is one `boundaries` element, and only `*.public.ts` and `*.module.ts` may be imported
from outside it. One rule covers every directory depth, so adding a level under `src/` needs no
change to `eslint.config.mjs`. `src/__tests__/module-boundary.spec.ts` runs ESLint over fixtures that
break the boundary on purpose, so the fence itself is tested — see
[`apps/api/docs/backend.md`](../apps/api/docs/backend.md) §4 for the full reasoning.

### 3.3 Modules

Each is `<domain>.module.ts` + `<domain>.controller.ts` + `<domain>.service.ts`, with `dto/` and
`__tests__/` beside it. Response shapes are not declared here — they come from
`@guild/shared/schemas`, and the object is built through
`verifyResponse(<shape>Schema, { … } satisfies <Shape>)`: `satisfies` is compile-time only, so an
`as` cast on a database enum passes it silently. `verifyResponse` parses outside production and is a
no-op in it. `attendance`, `battle-sessions`, `cat-race`, `characters` and `tactics` keep that mapping in a
`<domain>.codec.ts` beside the service.

| Module | Owns | Access |
|---|---|---|
| `health` | Liveness + a database ping | Public |
| `auth` | Discord OAuth2 sign-in, the single-use code exchange, refresh, `me` | Public except `me` |
| `characters` | Member CRUD, Discord identity and guild role | Capability `MEMBERS` (`JwtAuthGuard, CapabilityGuard` on the controller); deleting a member is `@RequireGuildLeader()` (an Admin or a Guild Leader). Who writes which row is one pure rule, `memberWriteDenial` (`member-write-policy.ts`), called by `CharactersService.update` and `remove`: an Admin writes anything; a Guild Leader writes every row of their Guild but an Admin's or a Guild Leader's (their own included), sets only `MEMBER` or `MANAGER` and the Grants; a Manager adds members (always `MEMBER`) and edits name, class and Discord ID of `MEMBER` rows only. A Grant counts as a role write. Only an Admin changes `guildId`. Appointing a Guild Leader counts the Guild's leaders (`MAX_GUILD_LEADERS`, 5) under an advisory lock keyed by the Guild, in the same transaction as the write |
| `audit` | The "Nhật ký" (§5 `AuditEntry`): `AuditService` writes and pages the log and sweeps lines older than 365 days; the module also registers the global `AuditInterceptor`. `common/audit/` holds the pieces a guard-level layer needs (`AuditSink` token, `@AuditSelfService`, `@AuditFederation`, `redactPayload`) because `common/` may not import a module. The web page is `/nhat-ky` (`features/audit`), a paged list on the `usePagedList` pattern in the "Quản lý" menu | `GET /audit`: Admin or Guild Leader (`@RequireGuildLeader()`), no Grant opens it |
| `guilds` | The Guild rows and their Discord configuration: each Guild's role, channels (`BotChannel`) and class channels (`ClassChannel`), and the class roles (`ClassRole`). `GuildsService` is the only reader and writer of these tables; the bot reaches it through `BotChannelService`. `DiscordServerClient` lists the server's roles and channels with the bot token for the "Bang hội" settings tab | Admin or Guild Leader (`@RequireGuildLeader()` on the controller) for the active Guild's role, channels and class channels; the class roles are `@RequireAdmin()` |
| `battle-sessions` | The week's schedule, deadlines, the Guild War session, time rules | Reads signed-in, writes need Capability `SCHEDULE` |
| `attendance` | Marking attendance and reading records; a "Không" answer also releases that member from the day's formation, through `team-builder`. Also **leaves** (`LeaveService`): a member's declared stretch of days away, and **Auto-attend** (`AutoAttendService`): a member's standing "Có" for every open day until they turn it off - both merged into the records at read time | Bearer required; reads are guild-wide for everyone, admin bypasses the deadline and marks for others |
| `bonds` | The **Bonds** (`BondsService`): which members have a "Nhất Tuyến Khiên" with each other. Either member declares or removes one for both, and whoever may edit a member's row does it on their behalf (the edit rule is asked of `CharactersService`); adding and removing are separate, never a replace of the whole list, so a stale screen cannot drop what the other member just declared. The Discord bond panel calls the same service. The team builder reads the active Guild's pairs | Bearer (own character only); the Guild's pairs: `TEAM_BUILDER`; another member's: `MEMBERS` under the member edit rule |
| `class-survey` | The **Class survey**: a named round with a deadline (`closesAt`, open while `now < closesAt`), at most one open at a time per Guild - `open` runs in a transaction under an advisory lock keyed by the Guild, so two admins at once cannot both open one. Opened only from Discord (`/khao-sat-luu-phai mo`, off the bot for now - [decision log](decisions/class-change-survey.md)); the web has no endpoint for it. Reads through `GET /class-surveys/current` (below). It never changes a member's class | Reads signed-in; opening needs an Admin or a Manager granted `/khao-sat-luu-phai`, checked by the Discord command |
| `team-builder` | Per-match formations, and the team names shown on the grid | Capability `TEAM_BUILDER`; the team colours alone (`TeamColorsController`) are readable by any signed-in user, for the tactics map |
| `tactics` | Guild war tactic drawings, token palette and Insignia names, each of the active Guild. The scene is one JSON document per tactic, parsed with Zod on every read (`tactics.codec.ts`) | Reads signed-in, writes need Capability `TACTICS` (`CapabilityGuard` per handler) |
| `cat-race` | The prize draw ("Đua mèo"): an event holds prizes, a roster and rounds. The server picks each winner with `crypto.randomInt` inside one transaction that first locks the event row, and stores the round before the web app animates it; the draw rules are pure functions in `cat-race.rules.ts`. The Discord summary post lives in `discord-bot` and reads the winners through `cat-race.public.ts`. Every route acts on the active Guild's events only: an event id of another Guild answers 404, the summary post included, and a roster takes only members of the event's Guild | Capability `CAT_RACE` (`JwtAuthGuard, CapabilityGuard` on the controller) |
| `discord-bot` | The Discord interactions endpoint, the slash command registry, attendance recorded from Discord - by command (`/diem-danh`, `/diem-danh-ho`) **and by button**: the private attendance board answers with a Có/Không button per match, and the two guild-wide messages carry an "Điểm danh ngay" button that opens that board, a "Xin nghỉ" button that opens a leave form (a modal, whose submission reaches the router as a modal-submit interaction) and a "Tự động điểm danh" button that opens a private panel with the caller's state and one "Bật" / "Tắt" button (pressing it rewrites that private panel in place), and a "Khai Nhất Tuyến Khiên" button that opens a private panel with the caller's Bonds, a "Thêm người" user select and a "Gỡ người" string select, each selection saving through `BondsService` and rewriting that panel (accounts that cannot be declared are listed with the reason), all reaching the router as message-component interactions - the weekly schedule announcement (`/thong-bao`), the cat race summary post posted to the general-notice channel, the Team notices (a direct message per placed member and match, sent after the formation announcement), the daily attendance reminder (posted in each Guild's "Bang chiến" channel, pinging every member who has not answered) - run by Vercel Cron, or by hand with `/nhac-diem-danh` - and the welcome for a new member (`/chao-mung`), which links three of the Guild's configured channels plus the class channel of the newcomer's sect - their one class role, else the class in their profile; the sect line is left out when neither gives a class or the Guild has no channel for it (no command takes a Guild option: each runs in the caller's Guild, except that an Admin's `/diem-danh-ho` follows the person named and their `/chao-mung` follows the newcomer's profile, else the one Guild role in the `data.resolved` Discord sends, else the Admin's own; a missing, unknown or unusable option gets a private sentence saying what to do, and the removed `/cau-hinh-kenh` one pointing to the settings tab), and the Class survey announcement (`/khao-sat-luu-phai mo`, a public post pinging the guild role with a "Điền khảo sát" button carrying the survey id in its `custom_id`; the button opens a private panel with a string select menu - a message-component interaction whose chosen value arrives in `data.values` - where "Giữ nguyên" saves at once and a class rewrites the panel in place with "Chắc chắn" / "Đang cân nhắc" buttons, every save going through `ClassSurveyService.answer`, the same method the web calls). The last five are admin only | Discord's Ed25519 signature for interactions; `CRON_SECRET` in a bearer header for the scheduled reminder - no JWT, no session; the identity comes from the signed payload and the write rules stay `AttendanceService`'s |

Endpoints, all behind the `/api` prefix:

| Method | Path | Purpose | Access |
|---|---|---|---|
| `GET` | `/health` | API + database status | Public |
| `GET` | `/auth/discord` | Start the Discord OAuth2 flow (redirects) | Public |
| `GET` | `/auth/discord/callback` | Discord callback; redirects back to the web app | Public |
| `POST` | `/auth/discord/exchange` | Trade the one-time code for a token pair | Public |
| `GET` | `/auth/register/:token` | What the "Hoàn tất hồ sơ" page prefills for a pending registration: the Guild, the suggested name and class. Does not consume the token; 401 when it is unknown, used or older than 15 minutes | Public |
| `POST` | `/auth/register` | Finish a first sign-in: body `{ token, name, guildClass }`; consumes the token once, creates the member in the Guild the role chose and returns the token pair. 401 for a spent token, 409 when the Discord ID got a member meanwhile | Public |
| `POST` | `/auth/refresh` | Exchange a refresh token for a new pair | Public |
| `GET` | `/auth/me` | Session behind the current access token | Bearer |
| `POST` | `/auth/login` | Tombstone of the old username/password login — always `410 Gone`, kept only until every cached web build is gone | Public |
| `GET` | `/characters` | Member list | Admin |
| `GET` | `/characters/class-sync` | `{ isSynced }`: whether class roles are configured, so the members tab can say a class is synced from Discord | Admin |
| `POST` | `/characters` | Create a member | Admin |
| `PATCH` | `/characters/:id` | Update a member | Admin |
| `DELETE` | `/characters/:id` | Delete a member; a Guild Leader cannot delete an Admin or a Guild Leader | Admin, Guild Leader |
| `GET` | `/guilds/discord` | The active Guild's Discord role, seven channels and class channels | Admin, Guild Leader |
| `PUT` | `/guilds/discord` | Replace them; 409 when the role already marks the other Guild | Admin, Guild Leader |
| `GET` | `/guilds/discord/server` | The Discord server's roles and postable channels, read live with the bot token; 502 when Discord cannot be read | Admin, Guild Leader |
| `GET` | `/guilds/class-roles` | The Discord role of each class, for the whole Federation | Admin |
| `PUT` | `/guilds/class-roles` | Replace them; 400 when one role marks two classes | Admin |
| `GET` | `/audit` | One page of the "Nhật ký", newest first; query `page`, `pageSize`, `actor` (name or Discord ID), `action` (route, command or button), `from` and `to` (Vietnam days, inclusive) and `guildId`. An Admin reads every Guild and the Federation-level entries, the `guildId` filter narrowing them; a Guild Leader reads their own Guild only and the filter is ignored; no Grant opens it | Admin, Guild Leader |
| `GET` | `/battle-sessions/weeks` | Weeks an admin may edit | Admin |
| `GET` | `/battle-sessions/current-week` | The open attendance week (every attendance screen reads it) | Bearer |
| `GET` | `/battle-sessions` | Matches of a week with their deadlines | Bearer |
| `POST` | `/battle-sessions` | Add a scrim (not at a battle time already passed) | Admin |
| `PATCH` | `/battle-sessions/:id` | Edit a match not yet fought; the new battle time cannot be in the past | Admin |
| `POST` | `/battle-sessions/:id/reopen-attendance` | Reopen a day an announcement closed, while its deadline is still ahead | Admin |
| `DELETE` | `/battle-sessions/:id` | Delete a scrim not yet fought (Guild War cannot be deleted) | Admin |
| `GET` | `/attendance/characters` | Characters for the attendance board (the whole guild, any role) | Bearer |
| `GET` | `/attendance/records?weekStart=` | Attendance entries of a week, the open one by default (the whole guild, any role) | Bearer |
| `GET` | `/attendance/summary?weekStart=` | Yes/no counts per match of a week, the open one by default, no identities. **No caller today** — kept for the attendance dashboard | Bearer |
| `GET` | `/leaves` | Leaves that are not cancelled and have not ended, soonest first (the whole guild, any role) | Bearer |
| `POST` | `/leaves` | File a leave; clears the answers and line-up slots it covers | Bearer (own character; admin files for anyone; never for a day before today) |
| `POST` | `/leaves/:id/cancel` | Cancel a leave (stamps `cancelledAt`; a second call returns it unchanged) | Bearer (own leave, or admin) |
| `GET` | `/auto-attend/me` | Whether the caller's Auto-attend is on, and since when | Bearer (own character; 404 without one) |
| `PUT` | `/auto-attend/me` | Turn the caller's Auto-attend on or off (`{ enabled }`); asking for the state it is already in changes nothing | Bearer (own character only - nobody switches it for somebody else) |
| `GET` | `/bonds` | Every Bond of the active Guild with both members in it, as `{ characterIds: [id, id] }`, for the team builder | `TEAM_BUILDER` |
| `GET` | `/bonds/members/:id` | The Bonds of a member of the active Guild, shaped as `/bonds/me`. 404 for a member of another Guild, 403 for a row the caller may not edit | `MEMBERS`, under the member edit rule |
| `PATCH` | `/bonds/members/:id` | Save `{ add, remove }` on that member, all or nothing, and return their Bonds. 400 for adding the member themselves or an id in both lists, 404 for adding someone of another Guild. Audited unless the row is the caller's own | `MEMBERS`, under the member edit rule |
| `GET` | `/bonds/me` | The caller's Bonds, whoever declared them, as `{ characterId, name, guildClass }` ordered by name | Bearer (own character; 404 without one) |
| `PUT` | `/bonds/me/:characterId` | Declare a Bond with a member of the caller's Guild; one already there changes nothing. 400 for oneself, 404 for a member of another Guild | Bearer (own character only) |
| `DELETE` | `/bonds/me/:characterId` | Remove a Bond, whoever declared it; one not there changes nothing | Bearer (own character only) |
| `GET` | `/class-surveys/current` | The active Guild's open Class survey, else its latest closed one, else `survey: null`; always with a row per `Character` of that Guild (any role) and each one's answer (`null` until answered). `isOpen` is computed by the server | Bearer |
| `PUT` | `/class-surveys/:id/answers/me` | Save the caller's own answer (upsert per survey and Character): body `{ kind: "KEEP" }` or `{ kind: "CHANGE", targetClass, confidence }`; stores the caller's current class as `fromClass`. 404 for an unknown survey, a survey of another Guild, or a caller with no `Character`; 403 when the caller is not a member of the active Guild (an Admin viewing the other Guild); 400 once `closesAt` has passed or when `targetClass` equals the current class. Nobody answers for somebody else; Discord saves through the same `ClassSurveyService.answer` | Bearer |
| `POST` | `/attendance` | Mark one character for one match (with a reason when the answer is "Không") | Bearer (own character; admin marks for anyone and bypasses the deadline) |
| `GET` | `/team-builder/weeks` | Weeks that still have roster data | Admin |
| `GET` | `/team-builder/formations?weekStart=` | Match rosters of a week, each day with its `version` | Admin |
| `PUT` | `/team-builder/formations/:sessionId` | Overwrite one match's roster; the body carries the `version` it was based on, a stale one is refused with 412. A slot holds a member's id or a Guest's `guest:<id>` (`occupantOf` in `@guild/shared/lib`); a Guild War roster holding any Guest is refused with 400 | Admin |
| `POST` | `/team-builder/formations/:sessionId/announce` | Post the day's roster images to Discord with the gathering announcement, then close that day's attendance | Admin |
| `POST` | `/team-builder/formations/:sessionId/notify-members` | Direct-message each placed member which team they are in, one message per match, from the saved formation, with the team card image when the body carries one for that match and team; refuses a day whose attendance is still open | Admin |
| `GET` | `/team-builder/team-settings` | Names, colours and icons of the grid's team columns, as `{ names, colors, icons, version }` | Admin |
| `PUT` | `/team-builder/team-settings` | Overwrite the whole names, colours and icons bundle; the body carries the `version` it was based on, a stale one is refused with 412 | Admin |
| `GET` | `/team-builder/guests` | The active Guild's Guests (non-member fill-ins for scrim formations), ordered by name | Capability `TEAM_BUILDER` |
| `POST` | `/team-builder/guests` | Add a Guest (`{ name, guildClass }`); a name already on the Guild's list (case-insensitive, after trim) or a full list (`GUESTS_PER_GUILD_MAX`) is refused with 409 | Capability `TEAM_BUILDER` |
| `PATCH` | `/team-builder/guests/:id` | Rename a Guest, change their class, or both; 404 for a Guest of another Guild, 409 for a taken name | Capability `TEAM_BUILDER` |
| `DELETE` | `/team-builder/guests/:id` | Delete a Guest from the list (204); 404 for a Guest of another Guild | Capability `TEAM_BUILDER` |
| `GET` | `/team-builder/team-colors` | Colours teams were given, as `{ "1": "RED", ... }`; a team on its default colour is absent. Its own controller, because the other `/team-builder` routes need Capability `TEAM_BUILDER` and the tactics map is open to the whole guild | Bearer |
| `GET` | `/tactics` | Tactics, newest edit first, without their scenes | Bearer |
| `GET` | `/tactics/insignia` | The seven Insignia in display order, each as `{ key, icon, label, defaultLabel }` under its current name | Bearer |
| `PUT` | `/tactics/insignia/:key` | Rename an Insignia for the active Guild; a name equal to the default restores it; a taken name is refused with 409 | Capability `TACTICS` |
| `DELETE` | `/tactics/insignia/:key` | Restore an Insignia's default name (idempotent) | Capability `TACTICS` |
| `GET` | `/tactics/token-presets` | The palette's saved tokens, in display order | Bearer |
| `POST` | `/tactics/token-presets` | Add a palette token | Admin |
| `DELETE` | `/tactics/token-presets/:id` | Delete a palette token (tactics already drawn keep theirs) | Admin |
| `GET` | `/tactics/:id` | One tactic with its whole scene and its notes | Bearer |
| `POST` | `/tactics` | Create a tactic holding one empty stage | Admin |
| `PATCH` | `/tactics/:id` | Rename a tactic, or rewrite its description or its notes | Admin |
| `PUT` | `/tactics/:id/stages` | Overwrite the whole scene | Admin |
| `DELETE` | `/tactics/:id` | Delete a tactic | Admin |
| `GET` | `/cat-races` | Cat race events, newest first | Admin |
| `GET` | `/cat-races/prefill` | Prizes of the latest event, to start a new one from | Admin |
| `POST` | `/cat-races` | Create an event with its roster and prizes | Admin |
| `GET` | `/cat-races/:id` | One event with roster, prizes, entrants and rounds. Carries `discordId` and `discordAvatar` of the participants - the one place besides `/auth/me` they leave the API, acceptable because only an admin can call it | Admin |
| `PATCH` / `DELETE` | `/cat-races/:id` | Rename or change mode (before any round) / delete an event with no round | Admin |
| `PUT` | `/cat-races/:id/participants` | Replace the roster and ticket counts | Admin |
| `POST` / `PATCH` / `DELETE` | `/cat-races/:id/prizes[/:prizeId]` | Add, edit, or delete a prize | Admin |
| `PUT` | `/cat-races/:id/prizes/:prizeId/entrants` | Replace who may win a prize | Admin |
| `POST` | `/cat-races/:id/rounds` | Draw one round; the response carries the winner and the field that ran | Admin |
| `POST` | `/cat-races/:id/rounds/:roundId/void` | Void a round with a reason | Admin |
| `POST` | `/cat-races/:id/end` | End the event (idempotent) | Admin |
| `POST` | `/cat-races/:id/announce` | Post the summary to the `GENERAL_NOTI` channel | Admin |
| `POST` | `/discord/interactions` | Receive an interaction from Discord — slash command or button press — and answer it | Discord's Ed25519 signature |
| `GET` | `/cron/attendance-reminder` | Post each Guild's attendance reminder in its "Bang chiến" channel, pinging the members missing an answer for every deadline due for a reminder today (§6), then delete audit lines older than 365 days. `GET` because Vercel Cron only issues GET | `CRON_SECRET` in `Authorization: Bearer` |

The bot's path through the API is deliberately different from the web app's — no JWT, no session,
one signature check at the door:

```mermaid
flowchart TB
    D["Discord"] -->|"POST /api/discord/interactions"| G{"DiscordSignatureGuard<br/>Ed25519 over the raw body"}
    G -->|"bad signature"| E["401 — the only answer<br/>Discord accepts when saving the URL"]
    G -->|"ok"| S["interaction.schema — Zod"]
    S --> R{"InteractionRouter<br/>switch on the interaction type"}
    R -->|"ping"| P["pong"]
    R -->|"application command"| C["commands/ registry, by name"]
    R -->|"message component"| BT["attendance buttons<br/>board Có/Không, Điểm danh ngay, Xin nghỉ (opens the modal), or Tự động điểm danh (opens the private panel, whose Bật/Tắt → AutoAttendService), or Khai Nhất Tuyến Khiên (opens the private panel, whose two selects → BondsService), or Điền khảo sát (opens the private panel, whose select menu and Chắc chắn/Đang cân nhắc buttons → ClassSurveyService.answer)"]
    R -->|"modal submit"| LV["leave form → LeaveService"]
    C --> AR["ActorResolver<br/>Discord ID → Character"]
    BT --> AR
    AR --> SVC["AttendanceService · BattleSessionsService · CharactersService<br/>through each module's *.public.ts"]
    SVC --> DB[("PostgreSQL")]
```

Two things that path does **not** get its own copy of: identity and the write rules. `ActorResolver`
turns the signed Discord ID into a `Character`, and the answer is written by the same
`AttendanceService` the website calls — so a deadline holds identically in both places. A new command
is one file in `commands/` plus one line in `commands/index.ts`; see §7.

### 3.4 Cross-cutting contracts

- **Response shape.** Success is `{ data }` (transform interceptor); errors are
  `{ statusCode, message, errors?, path, requestId, timestamp }` (exception filter). `message` is
  already Vietnamese and is meant to be shown to the user verbatim.
- **Request id.** `request-id.middleware.ts` mints it, and every response carries it as an
  `x-request-id` header, so a user-reported error maps to one request. It is middleware and not an
  interceptor because Nest runs middleware *before* guards: while the id was minted in the
  interceptor, every request a guard rejected — each 401 and 403 — got no id and no log line at all.
- **Who logs what.** The logging interceptor covers requests that succeed; `AllExceptionsFilter`
  covers every failure — `warn` with one line for 4xx, `error` with a stack for 5xx. The split is
  deliberate: an interceptor never runs when a guard rejects, so the filter has to own that half.
  Together they log each request exactly once.
- **Env.** Validated by a Zod schema at boot; anything missing or malformed kills the process with a
  Vietnamese message instead of failing halfway through. `DIRECT_DATABASE_URL` is deliberately absent
  from the schema — only the Prisma CLI may read it, never the runtime.
- **Auth.** Identity comes from Discord OAuth2; the API owns the whole flow and is the only side that
  talks to Discord. A login reads the user's roles in the Federation's server: the Guild role decides
  the Guild, the class role the class, and a first sign-in goes through the "Hoàn tất hồ sơ" step
  (§4.3) - except for the rescue IDs in `DISCORD_ADMIN_IDS`, which always sign in as `ADMIN`. `JwtAuthGuard` requires a session and re-reads the role and Grants from the database on every
  request, for every token (a token's role can be a day old). `CapabilityGuard` (always after it)
  requires the Capability the route declares with `@RequireCapability(...)`, the `ADMIN` or
  `GUILD_LEADER` role for `@RequireGuildLeader()`, or the `ADMIN` role for `@RequireAdmin()`. No password is stored anywhere. Because the two apps live on different domains, the API hands
  the token pair over through a single-use code (`AuthExchange`, 60-second TTL) rather than a cookie.

### 3.5 Build notes

- **Webpack, not `tsc`** (`nest-cli.json` → `builder: "webpack"`), so `packages/shared` is bundled in
  and the output stays a single `dist/main.js`. The default `tsc` builder emits
  `dist/apps/api/src/main.js` because of files outside `rootDir`. Note that this build is **not** what
  production runs: Vercel compiles `src/main.ts` with its own `tsc` and ignores `dist/main.js` — see
  [`production.md`](production.md) §4.
- **Prisma Client is generated as CJS** (`moduleFormat = "cjs"`, `importFileExtension = ""`): the app
  runs CommonJS, ESM output breaks jest/ts-node via `import.meta`, and `.js`-suffixed imports break
  ts-node when it runs `prisma/seed.ts`.
- `src/generated/prisma` is generated (`postinstall` → `prisma generate`) and never committed.

## 4. Frontend (`apps/web`)

### 4.1 Stack

Next.js 16 App Router (React 19) · Tailwind CSS 4 + shadcn/ui on `@base-ui/react` · TanStack Query
for server state · Zustand for UI state · dnd-kit on the team builder ·
Konva (`react-konva`) on the tactics board · next-themes for the light/dark theme · Vitest.

All user-facing copy is **Vietnamese**.

### 4.2 Layers

```
apps/web/
├── app/              # routing and layout ONLY — one thin page per route
├── proxy.ts          # session refresh + sign-in requirement, runs before every page request
├── features/         # all the logic, one folder per feature
│   └── <feature>/
│       ├── api/      # "use server" request functions (through apiFetch) + query key factory
│       ├── hooks/    # TanStack Query hooks
│       ├── store/    # Zustand, UI state only
│       ├── lib/      # pure feature logic (labels, derivations)
│       ├── types/    # feature-internal types
│       ├── components/
│       └── index.ts  # the feature's public surface (auth adds server.ts + core/, see below)
├── components/
│   ├── ui/           # shadcn CLI output — edited only for app-wide changes
│   ├── shared/       # cross-feature wrappers and the app shell
│   └── providers.tsx # ThemeProvider (next-themes) + QueryClientProvider + Toaster
├── hooks/            # cross-feature hooks (use-table-pagination, use-invalidate, use-session-recovery)
├── config/           # routes.ts (ROUTES), api.ts (FETCH_API_URL, PUBLIC_API_URL)
└── lib/              # api-client.ts (apiFetch + ApiError), format.ts, keyboard-target.ts, motion.ts, page-banners.ts, utils.ts, …
```

Features: `attendance`, `auth`, `bonds`, `cat-race`, `class-survey`, `landing`, `members`, `settings`, `tactics`, `team-builder`.

`auth` is the one feature with **three** entry points instead of one, split by runtime rather than by
public/private, because the split is what the runtimes force:

| Entry point | Runtime | Holds |
|---|---|---|
| `index.ts` | anywhere | Components and hooks — safe for a Client Component |
| `server.ts` | Server Components, Server Actions, Route Handlers | Everything touching cookies: `getSession`, `getAccessToken`, `authHeader`, `createSession`, `fetchMe`. Marked `server-only` |
| `core/index.ts` | Edge | `verifyJwt`, `decideAccess`, the cookie names — no `next/headers`, so `proxy.ts` can load it |

That is not tidiness. Before the split, `members-panel.tsx` importing the barrel for `useSession`
alone pulled `next/headers` into a Client Component and **broke the whole build**.

Rules, in the order they get broken:

- `app/` is routing and composition only. Logic lives in `features/<feature>/`.
- Server data → **TanStack Query** in `features/<feature>/hooks`. **Never** put an API response in
  Zustand. UI state (filters, dialogs, drag state) → **Zustand** in `features/<feature>/store`.
- **`lib/api-client.ts` is the only place that calls `fetch` against the backend.** Feature request
  functions wrap `apiFetch` in `features/<feature>/api/`; components never fetch and never call
  `useQuery` directly — they call the feature's hook. Both are lint errors
  (`apps/web/eslint.config.mjs`).
- **Those request functions are Server Actions** (`"use server"`), and that is forced, not stylistic:
  the access token lives in an httpOnly cookie, so only the server can read it and attach
  `Authorization: Bearer`. Every feature builds that header with the one `authHeader()` from
  `@/features/auth/server`.
- Errors arrive as `ApiError` with the backend's Vietnamese `message`; render it as-is.
- Never import another feature's internal file — go through its `index.ts`, or, for `auth`, the
  runtime-appropriate entry point above. Enforced by `eslint-plugin-boundaries`;
  `lib/cache-graph.ts` may import `features/*/api/*-keys.ts` directly.
- `components/ui/` is shadcn CLI output, edited only for changes every screen should get (contrast,
  size, surface). A variant one feature needs is a wrapper in `components/shared/`. Everything
  there comes from the shadcn CLI in its Base UI flavour (`style: "base-nova"`); no Radix, no
  hand-written primitives.
- Prefer Server Components; `"use client"` only where interactivity requires it.
- Import with `@/`; shared code by real package name (`@guild/shared/*`), never a path into the
  package. Route paths come from `config/routes.ts`, never string literals.

Display conventions (icons vs. badges, action buttons, tables) live in
[`display.md`](../.claude/rules/web/display.md) and [`interaction.md`](../.claude/rules/web/interaction.md);
the reasoning behind them and this layout is in [`../apps/web/docs/frontend.md`](../apps/web/docs/frontend.md) §6.

### 4.3 The session

A visitor without a session reaches two pages: `/trang-chu`, the guild's public page, and
`/dang-nhap`. Signing in starts at the latter. The button
there navigates to the API, which drives the Discord OAuth2 flow and finally redirects back to
`/dang-nhap/discord` with a single-use code. That route is a **Route Handler**, not a page, because a
Server Component cannot write cookies: it trades the code for the token pair and stores it.

`/dang-nhap` sends a visitor who **already** has a session straight on to `?redirect=`, or to the
bare `/` (and from there to the attendance page at `/diem-danh`) when that is absent, rather than
showing a login form to somebody who is logged in.
The value goes through `safeRedirect` from `@guild/shared/lib` first, the same rule the API applies
to the redirect it packs into the OAuth state: it is a query parameter, and an unchecked one makes
the login page an open redirect. That bounce is what lets the Discord bot's "Mở website" button
point at `/dang-nhap?redirect=%2Fdiem-danh%3Fbang%3D<slug>` and land both a signed-in member and a
signed-out one on attendance (`discord-bot/entry-buttons.ts`). The slug is the posting Guild: it moves
an Admin working in another Guild to that one, and changes nothing for anybody else.

The API signs an access token (1 day) and a refresh token (1 week). The web app keeps both in
**httpOnly cookies**; nothing about the session is readable by client JavaScript. The access token
carries the Discord ID (`sub`) and the guild role.

`proxy.ts` runs before every page request and does two things: it renews the pair when the access
token has expired but the refresh token has not (the proxy is the only place in Next.js that can
write cookies for any request), and it applies `decideAccess` — **every page needs a session** except
`/dang-nhap` and `/trang-chu`. The proxy does not judge roles: the token's role can be a day old.

The bare **`/`** has no page of its own; the proxy answers it for both states. A signed-out request
is sent to `/trang-chu`, not to the login page: the bare domain is the address people are given, so
somebody who has never signed in meets the guild's public page rather than a form for an app they know
nothing about. A signed-in request is sent to `/diem-danh`, the week's attendance page. Only `/` is
special-cased when signed out - every other path was typed deliberately, and sending someone who asked
for `/xep-team` to a page about the guild loses where they were going. A misconfigured `AUTH_SECRET`
overrides it and still goes to the login page, because that is the only screen rendering
`WEB_AUTH_ERROR.sessionInvalid`.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant W as apps/web
    participant A as apps/api
    participant D as Discord

    B->>W: /dang-nhap
    B->>A: GET /auth/discord
    A-->>B: redirect to Discord
    B->>D: authorise
    D->>A: GET /auth/discord/callback?code
    Note over A: exchanges the code with Discord,<br/>reads the user's roles and nick in the server,<br/>resolveMembership decides (rescue IDs skip it)
    A->>A: store an AuthExchange row, 60s TTL
    A-->>B: redirect to /dang-nhap/discord?code
    B->>W: Route Handler, not a page —<br/>a Server Component cannot write cookies
    W->>A: POST /auth/discord/exchange
    A-->>W: access token 1d + refresh token 1w
    W-->>B: both in httpOnly cookies
```

The single-use code exists because the two apps live on different domains: the API cannot set a
cookie the web app will read, so it hands the pair over through `AuthExchange` instead.

**Who is let in, and into which Guild, is decided by Discord roles, not by a pre-filled
`Character.discordId`.** The OAuth scope is `identify guilds.members.read`; after the code exchange the
API reads the user's roles and nickname with `GET /users/@me/guilds/{DISCORD_GUILD_ID}/member`, using
the user's own token, which is never stored. A Discord error on that read is an upstream error, never
"not in the server". The pure `resolveMembership` (`modules/auth/membership.ts`) turns the member, the
Guilds' role ids, the class roles and the existing `Character` row into one verdict, and
`AuthService.handleCallback` only carries it out:

1. A rescue admin (`DISCORD_ADMIN_IDS`) signs in as ADMIN without the member being read.
2. Not in the server: `khong-o-server`.
3. An existing ADMIN signs in whatever Guild roles they hold; their class still syncs.
4. Guild roles are counted among the Guilds **linked to Discord** (`Guild.discordRoleId` set): two
   refuse with `trung-role-bang`, even for an existing member; none refuses with `khong-thuoc-bang`,
   unless the member exists and their own Guild is not linked yet (so the release does not lock Giang
   Hồ out before an Admin fills the role in); one names the target Guild.
5. An existing member whose target Guild differs is moved by `CharactersService.moveToGuild` (cause
   `SIGN_IN`), then the class is synced: exactly one class role overwrites `Character.guildClass`; none
   or several keep it. The in-game name is never synced.
6. No member row: a `PendingRegistration` row (15 minutes, single-use) is stored and the browser goes to
   `/dang-nhap/hoan-tat?token=`. That page (`GET /auth/register/:token`, which does not consume the
   token) prefills the nickname (else the Discord name) and the class when exactly one class role is
   held; `POST /auth/register` consumes the token with an atomic update, creates the member in the
   Guild the role chose and returns the token pair. A member is never created without this step.

`CharactersService.moveToGuild(memberId, guildId, cause)` is the only writer of `Character.guildId`; the
sign-in and an Admin's PATCH of `guildId` both go through it. In one transaction it applies
`roleAfterMove` (a Manager and a Guild Leader drop to MEMBER and the Grants go, since the appointment
belongs to the old Guild; a role the same save changes is kept instead) and takes the member out of the formation cells of the old Guild's days still to be
played, with the same lock order and `formationVersion` bump as `releaseCharacterFromSession`. That
release is repeated in `characters` rather than called, because `team-builder` already imports
`characters` and the reverse import would be a cycle. Attendance, POVs and cat races stay in the old
Guild; leave and Auto-attend follow the person.

Hiding nav links is cosmetic. Real enforcement is a `can(await getActor(), Capability.X)` check in
each management page's server component, which reads the live role and Grants from `/auth/me` - and,
ultimately, the guards on the API.

## 5. Data model

Defined in `apps/api/prisma/schema.prisma`; that file is the source of truth and carries the
reasoning in comments.

```mermaid
erDiagram
    Guild ||--o{ Character : "has members"
    Guild ||--o{ BattleSession : "schedules"
    Guild ||--o{ TeamName : "names its teams"
    Guild ||--o{ TeamColorChoice : "colours its teams"
    Guild ||--o{ TeamIconChoice : "marks its teams"
    Guild ||--|| TeamNameVersion : "versions its team settings"
    Guild ||--o{ Tactic : "draws"
    Guild ||--o{ TacticTokenPreset : "keeps palette tokens"
    Guild ||--o{ TacticInsigniaName : "names its Insignia"
    Guild ||--o{ CatRaceEvent : "runs cat races"
    Guild ||--o{ ClassSurvey : "runs class surveys"
    Guild ||--o{ BotChannel : "posts to"
    Guild ||--o{ ClassChannel : "links class chats"
    Guild ||--o{ Guest : "borrows for scrims"
    Character ||--o{ AttendanceRecord : "answers"
    Character ||--o{ Leave : "is away"
    Character ||--o{ AutoAttendPeriod : "is auto-attending"
    Character ||--o{ ClassSurveyAnswer : "answers"
    Character ||--o{ Bond : "is paired in"
    ClassSurvey ||--o{ ClassSurveyAnswer : "collects"
    BattleSession ||--o{ AttendanceRecord : "is answered for"
    BattleSession ||--o{ FormationMatch : "is played as"
    FormationMatch ||--o{ FormationSlot : "has cells"
    Character ||--o{ FormationSlot : "occupies"
    Guest ||--o{ FormationSlot : "fills"
    CatRaceEvent ||--o{ CatRaceParticipant : "has"
    CatRaceEvent ||--o{ CatRacePrize : "offers"
    CatRacePrize ||--o{ CatRaceEntrant : "can be won by"
    CatRacePrize ||--o{ CatRaceRound : "is drawn in"
    Character ||--o{ CatRaceParticipant : "joins"
    Character ||--o{ CatRaceEntrant : "runs for"
    Character |o--o{ CatRaceRound : "won"
    BattleSession ||--o{ Pov : "has recordings"
    Character |o--o{ Pov : "submits"
    Pov ||--o{ PovView : "is opened in"

    AuthExchange { }
    PendingRegistration { }
    ClassRole { }
    AuditEntry { }
```

The last four hang off nothing on purpose. `ClassRole` is configuration of the whole Federation, not
of one Guild; `BotChannel`, `ClassChannel` and the team names, colours and icons, the token presets and the Insignia names hang
off their Guild only, never off a week or a battle day; `Tactic` belongs to its Guild but is
deliberately independent of the schedule (a tactic is not tied to a week or a battle day);
`AuditEntry` keeps plain ids so a line outlives its doer and its target; `AuthExchange` holds a `discordId` rather
than a foreign key, because a rescue admin may match no `Character` at all; `PendingRegistration`
holds one because its player has no `Character` yet.

| Model | Notes |
|---|---|
| `Guild` | One Guild of the Federation. A row rather than an enum, because per-Guild configuration hangs off it and an enum would be a second list to keep in step with the table. `id` is a fixed slug (`giang-ho`, `lon-ton`), also what the web sends in the active-Guild header; `name` is the display name; `discordRoleId` is the Discord role that marks a member and the one the bot pings, null while the Guild is **not linked to Discord yet** - an explicit state, not a missing value; it is unique, so a role marks one Guild only, and an Admin or that Guild's Guild Leader picks it in the "Bang hội" settings tab. Both rows are inserted by migration and no code creates or deletes one, so `GuildsService` caches the ids in process. The Guild a request acts on is settled once per request by `resolveActiveGuild` (`common/auth/active-guild.ts`): an Admin picks it with the `x-guild-id` header, everyone else is always in their own, and a rescue admin defaults to `giang-ho`. Services take it explicitly through `@CurrentGuild()`; there is no Prisma extension adding the filter. |
| `Character` | Member. `guildId` is the one Guild they belong to (required; rows from before the Federation were backfilled to `giang-ho`; `Restrict`, so a Guild with members cannot be deleted). The member routes act on the active Guild only, and a row of another Guild answers 404, never 403, so its existence does not leak; only an Admin may change a member's `guildId` by hand, and every change of it, by hand or at sign-in, goes through `CharactersService.moveToGuild` (§4.3). Id is a slug of the name plus a random suffix (`meo-beo-k7ma3x`), not a game id. `discordId` is nullable and unique - an admin types it in, and it is what a login resolves against; `role` is `GuildRole` - `ADMIN` (the whole Federation), `GUILD_LEADER` ("Đương Gia": every Capability and admin command inside their own Guild, at most five per Guild, appointed by an Admin only), `MANAGER` or `MEMBER`, defaulting to `MEMBER`; `capabilities` and `grantedCommands` are the Grants of a Manager (empty for every other role, which the member service keeps true on every write); `discordUsername`, `discordAvatar` and `lastLoginAt` are written on each sign-in so an admin can confirm the right person was linked. `discordAvatar` holds Discord's avatar **hash**, not a URL - the CDN URL format belongs to Discord and the web app builds it; it reaches the browser through `/auth/me` only, never through the members list. |
| `BattleSession` | One match in a week, in one Guild's schedule (`guildId`, required; rows from before the Federation belong to `giang-ho`). Attendance, formations and POVs follow the day and have no Guild column of their own. `weekStart` (Monday 00:00 VN) groups matches into weeks. Every Guild has its own Guild War each week, with the deterministic id `gw-<guildId>-<YYYY-MM-DD>` so it can be upserted idempotently; the deadline and the alternating match count are the same rule for every Guild. Scrims get a `cuid()`. `deadline` is the admin's value for a scrim, capped at 11:00 on the match day and prefilled by the form with that cap; for Guild War it is system-owned (11:00 Saturday). `formationVersion` is the roster's optimistic lock: every roster save and every server-side release of a member bumps it, and only `team-builder` writes it. `matchCount` is how many matches the day holds (1 or 2): an admin picks it for a scrim, defaulting to 2, while the system derives it for Guild War from the week's alternating rule. It is an **upper bound** on the number of `FormationMatch` rows, not an instruction — a two-match day may perfectly well be rostered with one formation shared by both. `attendanceClosedAt` is when an admin announced the line-up in Discord, which closes attendance regardless of `deadline`; null means the deadline alone still governs. |
| `Leave` | A stretch of Vietnam calendar days (`startDate`..`endDate`, both inclusive, `@db.Date`) a character will be away. It **never writes `AttendanceRecord` rows**: the effective answer is computed on read (§6). `createdAt` is the moment the coverage rule compares with a day's closing moment; `cancelledAt` is stamped instead of deleting, so days that closed before the cancel stay "Không". `createdByAdmin` / `cancelledByAdmin` capture the role at that moment (an admin's leave also covers closed days, an admin's cancel also releases them). `createdByCharacterId` / `cancelledByCharacterId` are plain ids, no relation, for the same reason as `markedByCharacterId`. A leave has no Guild column: it follows its member and covers only the days of the Guild that member is in now. |
| `AttendanceRecord` | One `(character, session)` pair, unique. The answer is `isPresent Boolean` — `true` = "Có", `false` = "Không"; not answered at all is the absence of a row. `markedAt` updates whenever the answer flips. `markedByCharacterId` records who pressed the button — no relation on purpose, so deleting that person cannot take someone else's entry with them. `reason` is the explanation (≤255 characters) attached to a "Không" answer; it is always `null` when `isPresent = true`, and the server decides that value itself rather than trusting the body. |
| `AuthExchange` | A single-use code the web app trades for a JWT pair after the API finishes the OAuth callback. Lives 60 seconds; expired rows are swept during the next exchange. Holds `discordId`, not a foreign key, because a rescue admin may match no `Character`. |
| `PendingRegistration` | A first sign-in waiting for the "Hoàn tất hồ sơ" step (§4.3): the `discordId`, the `guildId` the Guild role chose, the Discord profile read at the callback, and the prefills (`suggestedName`, `suggestedClass`). Lives 15 minutes and is single-use (`usedAt`, consumed by an atomic update); expired rows and an older row of the same `discordId` are swept when the next registration starts. No foreign keys: the player has no `Character` yet. |
| `AuditEntry` | One line of the "Nhật ký" (`/nhat-ky`). `at` is written from `Clock`; the doer is kept as `actorDiscordId`, `actorName`, `actorRole` (the role **at that moment**) and `actorMemberId`, with no foreign key, like `markedByCharacterId`; `guildId` is a plain id (null for an action on the whole Federation, such as the class roles); `source` is `WEB`, `DISCORD` or `SIGN_IN`; `action` is method and route (`PATCH /api/characters/:id`), or a command (`/thong-bao`) or a button name; `targetId` is `params.id` when there is one; `payload` is what was sent, passed through `redactPayload` (values under a `token`, `secret`, `password`, `authorization`, `cookie` or `signature` key removed, strings cut at 200 characters, arrays at 20 items, 5 levels deep, 8000 bytes in all); `before` and `after` hold the member snapshot (name, class, role, Grants, `discordId`, `guildId`) of a member change, or the names of the member's Bonds before and after a Bond save made for them, and nothing for other actions; `result` is `SUCCESS` or `DENIED`. Indexes `(guildId, at)` and `(at)` (the sweep and the Admin list). **`AuditService` is the only writer** and `record` never throws: a failed audit write is logged as an error and leaves the action standing. Written in three places and no more: `AuditInterceptor` (global, `common/audit/`) for every successful `POST`/`PUT`/`PATCH`/`DELETE` of an Admin, Guild Leader or Manager; `AllExceptionsFilter` for a 403 of any signed-in caller (guards run before interceptors, so only the filter sees it); the bot, in `requireCommand` (every admin command, allowed or refused), the Team notice "Gửi lại" button and an attendance button pressed for someone else. A route a member uses on themselves (own attendance, own leave, Auto-attend, POV submit, delete and open) is marked `@AuditSelfService()` and logged only when it acts on someone else. A member change hands its snapshots to the interceptor through `request.auditChange` (set by the members controller from `CharactersService`, and by the bonds controller from `BondsService`, which reads both lists in the writing transaction; the interceptor reads no database). `CharactersService.moveToGuild` writes its own entry (source `SIGN_IN`, the member as the doer, `guildId` the destination) only for a sign-in; an Admin's move is already the request's entry. The daily reminder cron deletes lines older than 365 days (`AuditService.sweep`) and a failed sweep does not fail the reminders. |
| `AutoAttendPeriod` | One stretch during which a member had Auto-attend on. Like `Leave` it **never writes `AttendanceRecord` rows**: the effective answer is computed on read (§6). `enabledAt` is the moment the coverage rule compares with a day's closing moment; `disabledAt` is stamped instead of deleting (null while it is on), so days that closed before the switch-off stay "Có". At most one period per character is running: the switch takes a per-character advisory lock. Cascades with the character. Like `Leave`, it covers only the days of its member's current Guild. |
| `Bond` | A pair of members with a "Nhất Tuyến Khiên", one row per pair whoever declared it, keyed `(characterAId, characterBId)`. A `CHECK` in the migration keeps the smaller id first by byte order (`COLLATE "C"`, the order JavaScript's `<` gives), so a pair declared from both sides is still one row and nobody is paired with themselves. No Guild column: every read returns only pairs whose two members are in one Guild now, so a move hides a Bond and coming back shows it again. Cascades with either character. |
| `ClassSurvey` | One Class survey round of one Guild (`guildId`, required; rows from before the Federation belong to `giang-ho`). Each Guild has at most one open at a time: `open` takes a transaction-scoped advisory lock keyed by the Guild, so the other Guild opening its own round never waits and two openers of one Guild cannot both succeed. Results, reminders and the Discord panel cover only the survey's Guild and its members; a survey id of another Guild answers 404, and a member answers only their own Guild's survey. `title`, `closesAt` (the last millisecond of the typed day, Vietnam time), `createdAt` written from `Clock`, `createdById` a plain id with no relation (the opener's Discord ID, so a rescue admin can open one). Open while `now < closesAt` |
| `ClassSurveyAnswer` | A member's answer, unique per `(survey, character)`, cascading with both. Follows its survey's Guild and has no Guild column of its own. `fromClass` is the member's class when they answered, so editing the profile later does not move the result. "Stay" is `targetClass` and `confidence` both null; "change" has both - a `CHECK` constraint keeps them together (Prisma cannot express it, so it lives only in the migration) |
| `FormationSlot` | One cell of the roster grid: a person, a note, or both. Its `slotId` ("team-3-pos-2") is built and read by `buildSlotId` / `parseSlotId` in `@guild/shared/lib`, together with the grid size (`TEAM_COUNT`, `SLOTS_PER_TEAM`), so the API can tell which team a cell belongs to; the column stays a free string and a row that does not parse is skipped, not fatal. A cell that is empty *and* unannotated has no row — that is how "slot 2 is empty" differs from "there is no slot 2". An answer of "Không" - or a leave covering the day - takes that member out of every cell of the day (`TeamBuilderService.releaseCharacterFromSession`): an annotated cell keeps its note and only loses its occupant, and a day already played is left untouched. A release that took someone out also bumps the day's `formationVersion`, so a stale draft cannot put them back unnoticed. **Deleting the member does the same thing**, guild-wide: the foreign key is `SetNull`, and `CharactersService.remove` deletes the cells that carried no note in the same transaction. A roster save keeps only members of the day's Guild: an id of another Guild's member is dropped exactly like a deleted member's, so the answer never tells the two apart. **A cell holds a member OR a Guest** (`guestId`), never both - a hand-written CHECK holds that. A scrim save drops a Guest of another Guild or an unknown one the same way; a Guild War save holding a Guest is refused. Deleting a Guest empties their cells the way deleting a member does (`GuestsService.remove`), played days included, and bumps no version. |
| `TeamName` | Display name of one team column, keyed `(guildId, team)`. Configuration of one Guild, not per battle day: the same names apply to every week and every match of that Guild. Rows from before the Federation belong to `giang-ho`. A team still showing its plain number has no row. Its optimistic lock lives in `TeamNameVersion`, not here: an empty map has no row to carry a version. |
| `TeamColorChoice` | Colour a Manager picked for one team, keyed `(guildId, team)`; per Guild like `TeamName`. A team on its default colour has no row, so `color` is never null and a team with a colour but no name is representable. `GET /team-builder/team-colors` serves the active Guild's colours to the tactics map. |
| `TeamIconChoice` | Icon a Manager picked for one team, keyed `(guildId, team)`, shown in the team colour in place of the colour dot; per Guild like `TeamName`. A team with no icon has no row, so `icon` is never null. |
| `TeamNameVersion` | Optimistic lock of one Guild's team names, colours and icons, saved as one bundle (the name is older than the rest): exactly one row per Guild, keyed `guildId`, inserted by the migration for both Guilds and never created by code. Saving one Guild's bundle replaces only that Guild's rows and bumps only its version. A missing row is a broken database and fails loudly on read. |
| `Guest` | A non-member a team builder borrows to fill a scrim formation ([spec](specs/scrim-guests.md)): a name and a class, nothing else - no login, no attendance, no Discord ID. Configuration of one Guild like `TeamName`, kept across every scrim day, at most `GUESTS_PER_GUILD_MAX` per Guild. `nameKey` (trim + lower-case of `name`) is unique per Guild, so the database refuses a duplicate whatever its casing. |
| `FormationMatch` | One match of a battle day's roster, `matchIndex` 1 or 2, assigned by the backend from the array position. The row exists even when nobody is placed yet — that is how "this day has 2 matches" differs from "match 2 is empty". Deleted with its `BattleSession` (cascade). |
| `BotChannel` | Which Discord channel one Guild's bot messages of a given kind go to, keyed `(guildId, purpose)`; per Guild like `TeamName`. `purpose` is the `BotChannelPurpose` enum (in step with `packages/shared/enums`, since the "Bang hội" settings tab sends it), seven values: `BANG_CHIEN` (the line-up announcement, the attendance reminder, and the link in each Team notice), `BAO_BAN` (linked from the line-up announcement), `NGHICH_THUY_HAN` and `KHAM_ACC` (linked from the `/chao-mung` welcome, with `BANG_CHIEN`), `GENERAL_NOTI` (cat race summaries), `ADMIN_ALERT` (where the cron reports a failed run or a missing reminder channel, and the Team notices the members they could not reach) and `POV` (new POV submissions). A purpose with no row is not configured: a message that needs it is refused with a sentence naming the Guild and the channel (`discord-config.ts`), except the admin alert, which only logs, the attendance reminder, whose run answers `no-channel`, and the POV post, which reports `NO_CHANNEL` and keeps the POV. Written only from the settings tab; read and written only through `GuildsService`. Rows from before the Federation belong to `giang-ho`; the four channels that lived in env variables start empty. The attendance reminder has no purpose of its own: it posts to `BANG_CHIEN`. |
| `ClassChannel` | The Discord chat channel of one class in one Guild, keyed `(guildId, guildClass)`. A class with no row has no channel picked. `channelId` is not unique: two classes may share a channel. The bot only links to it and never posts there, so the dropdown lists text, announcement, forum and media channels. Written from the "Bang hội" tab by an Admin or that Guild's Guild Leader, in the same transaction as the Guild's role and `BotChannel` rows; read and written only through `GuildsService`. |
| `ClassRole` | The Discord role that marks one class, for the whole Federation, keyed by `guildClass`: sign-in maps a member's class role to their class. A class with no row has no role picked. `discordRoleId` is unique, so one role marks one class only (the request schema refuses a duplicate with 400 first). Written from the "Bang hội" tab by an Admin; read and written only through `GuildsService`. |
| `Tactic` | One guild war tactic drawing of one Guild (`guildId`, required; rows from before the Federation belong to `giang-ho`). Every route acts on the active Guild only, and an id of another Guild's tactic answers 404 on read, rename, scene save and delete. `stages` is a `Json` column holding the whole scene document — `{ schemaVersion, stages }` per `tacticSceneSchema` in `@guild/shared` — rather than normalised stage and element tables: a new kind of drawn element is then a branch in the shared union and a branch in the renderer, with no migration, and the editor only ever saves the whole document anyway. The column is **untrusted on read** (an older app or a hand edit may have written it), so `tactics.codec.ts` parses it with Zod and fails loudly, naming the tactic, rather than returning an empty scene. `schemaVersion` is what makes a format change an upgrade step instead of guessed SQL over JSON: `liftTacticScene` in `@guild/shared` runs before the parse on both sides, and today it lifts a v1 document (which could be drawn in white) to v2 (where white became black). A token **keeps its `id` when a stage is duplicated**, so the same unit is recognisable on two neighbouring stages and the viewer can draw the path it takes; an id only has to be unique inside one stage, and every edit works on one stage at a time. Scenes saved before that rule carry a different id per stage and are paired by `label + icon` instead - see [`archive/specs/2026-09-23-tactic-stage-animation-design.md`](archive/specs/2026-09-23-tactic-stage-animation-design.md). `notes` is plain text (≤ 5000 characters) read beside the map; it is a column rather than part of the scene because it is not drawn, and it stays off `GET /tactics` - `description` is the list's one-line summary. |
| `TacticTokenPreset` | A named token in one Guild's tactics palette, shared by every tactic of that Guild (`guildId`, required; rows from before the Federation belong to `giang-ho`). Configuration of its Guild like `TeamName`. `label` is unique per `(guildId, label)`, and the duplicate check (against presets, Insignia names and numbered teams) looks inside the same Guild only, so both Guilds may name a token alike; deleting another Guild's preset answers 404. A token placed on a map does **not** point here: it captured the label and icon when it was dropped, so renaming or deleting a preset never rewrites a tactic drawn last week. |
| `TacticInsigniaName` | One Guild's own name for one of the seven Insignia, keyed `(guildId, key)` with the stable Insignia key from `@guild/shared`; per Guild like `TeamName` (rows from before the Federation belong to `giang-ho`). Renaming or restoring in one Guild leaves the other's names alone, and a name is taken only inside the same Guild. An Insignia on its default name has no row, so `label` never repeats a default. A row whose key is no longer in the shared list is skipped and logged on read. A token placed on a map captured its label at placement and is not rewritten by a rename. |
| `CatRaceEvent` | One prize-draw event of one Guild (`guildId`, required; rows from before the Federation belong to `giang-ho`). Participants, prizes, entrants and rounds follow the event and have no Guild column of their own; a new event prefills its prizes from its own Guild's latest event. `mode` (`CatRaceMode`: `STANDARD` or `TICKET`) is fixed once a round exists. `endedAt` null = open; `discordPostedAt` is set only after Discord accepted the summary. `createdAt` is written from `Clock`; `createdById` is a plain id, not a relation. The Featured race feature (`featuredAt`, the landing page's Bảng vàng) was dropped with the Federation. |
| `CatRaceParticipant` | A character in an event, with `tickets` 1-3 for the whole event (always 1 in `STANDARD`). Cascades with the event and with the character. |
| `CatRacePrize` | A prize line: name, `quantity`, `tier` (`PrizeTier`), `sortOrder`. |
| `CatRaceEntrant` | Who may still win a prize now; the winner leaves it, a voided round puts them back. Always a subset of the event's participants. Tickets are read from `CatRaceParticipant`, never copied. |
| `CatRaceRound` | One draw. The winner's name, class and tickets are captured at draw time, because `Character` is hard-deleted (`SetNull`). A voided round stays with `voidedAt` and `voidReason`. |
| `Pov` | One member's submission for one match of a battle day: a link to their recording, from `/pov` on Discord or the web form. Cascades with its `BattleSession`, and belongs to that day's Guild with no Guild column of its own: the day list, a day's POVs, "my POVs", open, hide and delete all read through the battle day's `guildId`, so a POV of another Guild answers 404 - even to its own submitter after they changed Guild. `matchIndex` is 1 to `matchCount`, checked by `PovService`. It hangs off the battle day and not off `FormationMatch`, because a day with no line-up yet has no such row. `submitterId` is `SetNull`, and `submitterName`, `guildClass`, `teamNumber` and `teamName` are snapshots taken at submission, so a rename or class change does not rewrite an old POV and a member who left keeps their recordings. Both team fields null means "Ngoài đội hình" (not placed in that match). Removal is soft: `removedAt` with `removedReason` (`REPLACED` when the member submits again for that match, `DELETED` when they delete it). The visible POV is the one with `removedAt` null; a partial unique index written in the migration (`WHERE "removedAt" IS NULL`) allows at most one per `(battleSessionId, matchIndex, submitterId)`, because Prisma cannot express it. `hiddenAt` with `hiddenById` is the hide by someone with the POV Capability, independent of removal; `hiddenById` is a plain id with no relation. |
| `PovView` | One opening of a POV in the app. The open endpoint writes it and is the only place the link leaves the server, so every opening is logged; repeated openings are repeated rows. Cascades with its `Pov`. `viewerId` is a plain id with no relation, so the view outlives the viewer leaving the guild; `viewerName` is the name at the moment of viewing. |

The label of a match ("Thứ 3 · 20:30") is **derived from `dateTime`**, never stored, so changing the
time changes the label everywhere.

## 6. Time and schedule rules

All instants are computed in **fixed UTC+7**, never the server's local time. The primitives — reading
a weekday or calendar parts in Vietnam time — live in `packages/shared/lib/vn-time.ts` and number
weekdays **ISO-style (1 = Monday … 7 = Sunday)**; the offset itself is not exported, because anyone who
needs it really needs one of those four functions. The week and deadline rules sit on top of them in
`apps/api/src/modules/battle-sessions/session-schedule.ts` and are the backend's business — the
frontend only mirrors `isAttendanceClosed` to grey out a column.

- An attendance week runs **Monday 00:00 → Saturday 23:59**.
- **A leave turns a day into "Không" at read time** (`attendance/leave-coverage.ts`, one pure function used by both the reads and the filing): the day's Vietnam calendar date is inside `startDate`..`endDate`, the leave was filed before the day's closing moment (`attendanceClosedAt`, else `deadline`; an admin's leave is exempt), and it was not cancelled before that moment (an admin's cancel releases closed days too). A pressed answer always wins over a leave, and the record the response returns carries `source: 'answer' | 'leave' | 'auto'`. Filing a leave deletes the character's records and line-up slots for the days it covers; cancelling does not bring them back. The reminder needs no change: a leave arrives as one more record, and a record existing is already the whole "answered" test.
- **Auto-attend turns an open day into "Có" at read time** (`attendance/auto-attend-coverage.ts`, folded in by `effectiveRecords`): the period was turned on before the day's closing moment and was not turned off before it - no date range and no admin exception, since only the member switches it. The precedence per cell is a pressed answer, then a leave, then Auto-attend; the record carries `source: 'auto'`. Turning it on deletes nothing (a "Không" pressed earlier stays), and turning it off leaves the line-up alone: an unanswered day is not a "Không", so `releaseCharacterFromSession` is not called. The reminder, the tallies and the team-builder pool read through the same records, so they need no change.
- The next week opens at **22:00 Saturday** (`getActiveWeek`). Between the close of one week and that
  moment, the finished week is still shown, read-only.
- Guild War is fixed at **20:00 Saturday**, generated by the system, and cannot be deleted.
- Every other match is a scrim entered by an admin, who also sets its deadline — but **no later than
  11:00 VN on the match day**, and never after the match itself (`deadlineCapFor`). The form prefills
  that same cap, so a prefilled deadline is never rejected. Admins can edit the open week and the
  next one (`getEditableWeeks`); past weeks are read-only.
- **Guild War's deadline is system-owned**: 11:00 Saturday of its week, the morning of the match
  (`guildWarDeadline`). Sending `deadline` for a Guild War match is a 400, and `ensureGuildWar`
  rewrites the value on every read so a stale row corrects itself.
- **Guild War's match count is system-owned too**: it alternates 2 → 1 → 2 by week, counted from the
  Monday 2026-08-31 anchor (that week plays 2), in `guildWarMatchCount`. Sending `matchCount` for a
  Guild War match is a 400, and `ensureGuildWar` rewrites it on every read, exactly like `deadline`.
- Past a match's deadline the column locks. Until then answers may flip freely. A request with a
  valid admin token bypasses the deadline.
- **Announcing a day's line-up in Discord closes that day too**, whatever its deadline says: the
  roster the guild has just been shown is the one it plays with, so `attendanceClosedAt` is stamped
  on the session and `isAttendanceClosed` — the one flag every reader asks — turns true. It is
  written once (re-announcing keeps the first moment) and only after Discord accepted the message. An
  admin still marks through it, which is where a genuine last-minute change goes, and the reminder
  skips it.
- **An admin reopens a day closed that way** (`POST /battle-sessions/:id/reopen-attendance`), which
  clears `attendanceClosedAt` — the way back from an announcement sent too early. Only while the
  deadline is still ahead: past it the day is closed regardless, so the endpoint refuses and
  `canReopenAttendance` — the flag the schedule screen draws its button from — is false. A day that
  is already open is returned untouched.
- The attendance reminder goes out at 09:00 VN. A deadline from **12:00** on is reminded about that
  same morning, an earlier one the morning before (`isReminderDay`, compared by Vietnam calendar
  day). A deadline already passed is left out, so a hand-run `/nhac-diem-danh` in the afternoon pings
  nobody who can no longer answer. The reminder is posted in each Guild's "Bang chiến" channel and
  pings each member still missing an answer once; a list too long for one message continues in
  further ones. No direct message is sent.
- `/nhac-diem-danh` takes an optional `pham-vi`: `today` (the default, and the only scope the cron
  uses) applies the rule above; `week` reminds about every deadline of the open week not yet passed,
  so an admin can nudge on Monday for a Wednesday match instead of waiting for Tuesday morning. The
  command answers at once with a deferred, ephemeral reply (Discord allows three seconds); the reminder is
  posted in `waitUntil` and the reply is then edited with the result.

Until 2026-08 the deadlines were fixed in code (10:00 on the match day, everything closing at 17:00
Thursday). They are now entered by an admin at `/thiet-lap`. The cap is enforced by **rejecting the
request with a Vietnamese message**, never by silently clamping the value the admin just typed — the
one exception is `prisma/fix-deadlines.ts`, a one-off migration of rows written under the old rules.

## 7. Where new behavior goes

| What you're adding | Where it goes |
|---|---|
| **A new API endpoint on an existing domain** | Controller method → service method in that module. Payload shapes as Zod schemas in `packages/shared/schemas`, wrapped as DTOs with `createZodDto`. A union body cannot be a DTO class: pass its schema to `@Body(new ZodValidationPipe(schema))` and give Swagger `@ApiBody({ schema: z.toJSONSchema(schema, { target: 'openapi-3.0' }) })`, as `class-survey.controller.ts` does. |
| **A new backend domain** | `src/modules/<domain>/` with `<domain>.module.ts`, `.controller.ts`, `.service.ts`, plus `dto/`. Register it in `app.module.ts`. Its request **and** response shapes go in `packages/shared/schemas/`. Add a `<domain>.repository.ts` only once the queries are complex or repeated; simple CRUD calls `PrismaService` from the service. |
| **A database column or table** | `prisma/schema.prisma` → `pnpm --filter api prisma:migrate` → commit the migration folder. Enums must stay in step with `packages/shared/enums`. Then check the Data API grants ([`production.md`](production.md) §5). |
| **A request/response shape, an enum, a validation rule** | `packages/shared` — never re-declared per app. |
| **A list that keeps growing** (server-paged, filtered) | Query and page schemas in `packages/shared/schemas/paged-list.schema.ts` (`pageQuerySchema`, `pagedSchema`). API: `pageArgs` and `toPage` in `apps/api/src/common/paging/paging.ts`; the query itself filters and pages in the database. Web: `usePagedList` in `apps/web/hooks/use-paged-list.ts` (returns `query`, `setFilters`, `clearFilters`, `isFiltered`, `pagination`, `result`), which keeps page and filters in the URL via `apps/web/lib/paged-query.ts`. Spec: [`specs/paged-list.md`](specs/paged-list.md). |
| **A new page** | A thin `app/<route>/page.tsx` that renders one feature component, the path added to `config/routes.ts`. Needs a Capability? Check `can(await getActor(), Capability.X)` in the page and guard the API; the proxy only requires a session. Readable without signing in? Add it to `PUBLIC_PATH_PREFIXES` in `features/auth/core/access.ts`, and remember every visitor on the internet can then read it. |
| **Frontend behavior for an existing feature** | Inside that `features/<feature>/`: request function in `api/`, hook in `hooks/`, UI state in `store/`, pure logic in `lib/`. Export it from `index.ts` only if another feature needs it. |
| **A new frontend feature** | A new `features/<feature>/` with the same folders and an `index.ts`. Do not reach into another feature's files. |
| **A component used by two or more features** | `components/shared/`. If it is a stock shadcn component, generate it into `components/ui/` with the CLI and wrap it. |
| **A cross-cutting backend concern** (logging, error shape, a header) | `src/common/` — interceptor, filter, guard or decorator. Never business logic. |
| **A new environment variable** | `env.validation.ts` (+ `.env.example`) on the API; `config/api.ts` on the web side. Then the tables in [`development.md`](development.md) §3 and [`production.md`](production.md) §3. |
| **A change to the week or deadline rules** | `session-schedule.ts` and its `__tests__` — nowhere else. The frontend must not re-derive a rule the backend owns. |
| **A display convention** (state icon, action button, table shell) | Follow, and extend, [`display.md`](../.claude/rules/web/display.md) or [`interaction.md`](../.claude/rules/web/interaction.md) with a wrapper in `components/shared/`. |
| **A new Discord slash command** | One file in `src/modules/discord-bot/commands/`, holding both its `definition` and its `execute`, plus one line in `commands/index.ts`. Then `pnpm --filter api discord:register`. Nothing else changes. |
| **A new Discord button** | A `custom_id` in `discord-bot/custom-id.ts` (encode **and** decode, so a stale button from an old build gets a clear message rather than a crash), plus a branch in `interaction-router.ts`. Never register it — buttons are not commands. |
| **Anything that needs to know the current time** | Inject `Clock` from `common/clock`. **Never `new Date()`** outside that seam: it is what lets the week and deadline rules be tested without freezing the system clock. |
| **Something that must run on a schedule** | A `crons` entry in `apps/api/vercel.json` pointing at a `GET` endpoint behind `CronSecretGuard`. **Never `@nestjs/schedule`**: the API is a Vercel Function, so no process is alive to tick and an in-process timer either never fires or fires whenever some unrelated request happens to wake an instance. The schedule is **UTC**, and the Hobby plan only guarantees the hour, not the minute — a rule needing an exact minute does not belong on this schedule. |
| **A tool only developers or CI run** | Its own package under `packages/`, private and imported by nobody — never inside `apps/`, where it would be built and deployed. `packages/ci-triage` is the pattern: no build step, its own lint and test scripts, and a path filter in `ci.yml` so those scripts actually run. |
| **Anything with a non-obvious "why"** | A spec in `docs/specs/`, then link it from the code comment. |

Tests sit next to what they cover: `__tests__/` beside the module or feature folder (Jest on the
API, Vitest on the web). There are no end-to-end tests; the `apps/api/test/` harness was removed on
2026-08-16 as unused.

## 8. What is deliberately absent

Recorded so nobody assumes otherwise: no preview deployments (both projects build on `main` only),
no staging environment, no verified backups, no monitoring or alerting, no application-level rate
limiting, and no automatic rollback. Details and consequences are in
[`production.md`](production.md) §6.

**Roster saves are optimistically locked; tactics are not.** `PUT /team-builder/formations/:sessionId`
and `PUT /team-builder/team-settings` carry the `version` the client's draft started from and answer 412
when it is no longer current (`BattleSession.formationVersion`, `TeamNameVersion`; spec
[`archive/specs/2026-10-05-f14-roster-optimistic-locking-design.md`](archive/specs/2026-10-05-f14-roster-optimistic-locking-design.md)).
The web app then offers reload or overwrite. `PUT /tactics/:id/stages` still overwrites from the payload:
two admins editing the same tactic means the later save wins with no conflict and no merge. That is an
accepted risk - the guild runs one or two admins - to revisit once three or more edit the same tactic
regularly.

Migrations are **not** in that list: the `migrate` job in `ci.yml` applies them after the tests go
green and before `deploy-api`, so new code never meets the old schema. They are still authored by
hand, locally with `prisma:migrate`, and committed.

The one scheduled job — the attendance reminder — reports its own trouble to the `ADMIN_ALERT`
channel (`ReminderService.runScheduled`). A run that throws posts one line and still fails the
request so Vercel records it; a refusal for lack of permission names the permissions to grant. A run
that has members to remind but no "Bang chiến" channel posts that instead and is not a failure; any
other run is silent. Nothing can alert
when the cron is never called at all, so that gap stays: check the Cron Jobs tab. That is also why
`/nhac-diem-danh` exists, to run the same code by hand and see the answer in chat.

The Team notices that follow a formation announcement report to the same channel
(`TeamNoticeService.notifyMembers`, through `AdminAlertService`): a first send that missed anyone
posts who and why, with one "Gửi lại" button per member whose message merely failed. The button
re-sends the text notice only — the team card is captured in the admin's browser and the note is
not stored — and only to someone holding the `TEAM_BUILDER` Capability. A retry, from the web or the
button, answers whoever retried and posts no new alert; the one exception is the web's "Thử lại"
after a notify request that failed as a whole, which is a send to everyone again. The buttons are
stateless, so pressing one twice messages that member twice.

**Jev is not a tenth quality gate.** `packages/ci-triage` asks an evaluation model what *kind* of
failure a red run is, and writes the answer into the run summary and the pull request. It is
diagnosis after the fact: it reviews no code, blocks no merge, and is deliberately absent from the
repository ruleset, because an answer expressed as a probability makes a flaky required check. See
[`ci-triage.md`](ci-triage.md).

CI does exist: `.github/workflows/ci.yml` runs the test suite, lint, Prettier, typecheck and build on
every push and pull request against `main`, then deploys when `main` is green. The jobs are filtered
by changed path, so a commit touching only one app runs and deploys only that half, and a docs-only
commit runs nothing — see [`production.md`](production.md) §4.
