# Frontend structure and conventions

Why `apps/web` is laid out the way it is, the rules that keep it that way, and the display
conventions every screen follows. This is the only doc under `apps/web/docs/`.

The rules themselves live in [`.claude/rules/web/`](../../../.claude/rules/web/) and load when an agent
touches a matching file; each section below opens with a `Rules:` line naming its file. This file keeps
the reasons, the diagrams and the worked examples. A new convention goes in the rule file, its reason here.

The binding description of what exists today — stack, `app/` vs `features/`, the session model —
is [`docs/architecture.md`](../../../docs/architecture.md) §4. When the two disagree, architecture.md
wins and this file needs fixing.

Running the app, env vars, commands: [`README.md`](../README.md).
The backend counterpart of this document: [`apps/api/docs/backend.md`](../../api/docs/backend.md).

---

## 1. The idea

`app/` is Next.js's routing surface, not a place to put code. Everything that *is* the product lives
in `features/<feature>/`, one folder per domain, each with the same internal shape and a single
public entry point. Same principle as the backend: **things that change together stay together**,
and a folder listing should tell you what the app does.

There are six features — `attendance`, `auth`, `landing`, `members`, `settings`, `team-builder` — and
they map one-to-one onto what a user can do, plus the public page that explains the guild to someone
who cannot do anything yet.

---

## 2. Overall layout

```
apps/web/
├── app/                            # routing and layout ONLY — one thin page per route
│   ├── layout.tsx                  # <Providers> + app shell
│   ├── diem-danh/page.tsx          # attendance (`/` has no page: the proxy redirects it)
│   ├── trang-chu/page.tsx          # public landing page
│   ├── lich-su-diem-danh/page.tsx  # attendance history
│   ├── xep-team/page.tsx           # team builder (admin)
│   ├── thiet-lap/page.tsx          # settings (admin)
│   └── globals.css                 # Tailwind 4 + theme variables
│
├── proxy.ts                        # ⭐ session refresh + sign-in requirement, before every page request
│
├── features/                       # ⭐ all the logic
│   └── <feature>/
│       ├── api/                    # request functions (through apiFetch) + query key factory
│       ├── hooks/                  # TanStack Query hooks
│       ├── store/                  # Zustand — UI state only
│       ├── lib/                    # pure feature logic (derivations, labels, diffing)
│       ├── types/                  # feature-internal types
│       ├── components/
│       ├── __tests__/              # beside the folder they cover (Vitest)
│       └── index.ts                # the feature's ONLY public surface
│                                   #   (features/auth adds core/index.ts — its Edge-safe surface)
│
├── components/
│   ├── ui/                         # shadcn CLI output — edited only for app-wide changes
│   ├── shared/                     # cross-feature wrappers and the app shell
│   └── providers.tsx               # QueryClientProvider + TooltipProvider
│
├── hooks/                          # cross-feature hooks (use-table-pagination, use-invalidate)
├── config/                         # routes.ts (ROUTES), api.ts (FETCH_API_URL, PUBLIC_API_URL)
├── lib/                            # api-client.ts, cache-graph.ts, format.ts, guild-class.ts, utils.ts
├── components.json                 # shadcn config (style: base-nova, lucide icons)
├── vitest.config.ts
└── tsconfig.json
```

Stack: Next.js 16 App Router (React 19) · Tailwind CSS 4 + shadcn/ui on `@base-ui/react` ·
TanStack Query for server state · Zustand for UI state · dnd-kit on the team builder · sonner for
toasts · Vitest.

All user-facing copy is **Vietnamese**. Identifiers and file names are English.

---

## 3. Inside one feature

Every feature has the same shape, so "where is this?" always has the same answer:

```
features/members/
├── api/
│   ├── members-api.ts              # "use server" — the calls that need the admin token
│   └── members-keys.ts             # query key factory
├── components/
│   ├── members-panel.tsx
│   ├── member-row.tsx
│   ├── member-form-dialog.tsx
│   └── delete-member-dialog.tsx
├── hooks/
│   ├── use-members.ts              # useQuery
│   └── use-member-mutations.ts     # useMutation + invalidation
└── index.ts                        # everything another module may import
```

Rules: [`data-flow.md`](../../../.claude/rules/web/data-flow.md).

`store/` and `lib/` appear only when the feature needs them — `members` has neither, `team-builder`
has both (a formation store, a pool filter store, and a dozen pure `lib/` modules with their own
tests).

A query key factory always lives in its own file (`*-keys.ts`), for two reasons. A `"use server"` API
module may only export async functions, so a plain `const` object cannot live there at all. And
`lib/cache-graph.ts` reads every feature's keys (§4, "Feature entry points"): a leaf file that imports nothing lets it
do so without dragging `apiFetch` — or a `"server-only"` barrel — along.

---

## 4. Data-flow rules

Rules: [`data-flow.md`](../../../.claude/rules/web/data-flow.md) and [`routing.md`](../../../.claude/rules/web/routing.md). Two of them need their reasons written down.

**Feature entry points.** `features/auth` has all three entries, because it has three runtimes:
`index.ts` for Client Components, `server.ts` for everything touching cookies (`getSession` pulls in
`next/headers` and `server-only`), `core/` for everything the Edge runtime can load. `proxy.ts` runs at
the Edge, so it imports `@/features/auth/core` and nothing deeper. Re-exporting a `next/headers`
module from the client-safe barrel breaks the whole app the moment any `"use client"` file imports
the barrel, even for an unrelated hook, and the error names the Pages Router rather than the real
culprit.

The **only** exception to "no internal imports" (formerly §4 rule 5): `lib/cache-graph.ts` imports
`features/<feature>/api/*-keys.ts` from all four features. "Writing this data makes that screen
stale" is cross-feature knowledge - no single feature owns it, so burying it in the writing feature
puts it in the wrong place. Import the key file directly, **not** the barrel: attendance's barrel
drags in `"server-only"`, and since all four features import `useInvalidate` back, going through
barrels would create import cycles. A `*-keys.ts` file imports nothing, so both problems disappear. A
missing dependents entry for a new `CACHE_TOPICS` line is a compile error.

The feature boundary, `fetch` outside `lib/api-client.ts`, and TanStack Query imports outside
`features/*/hooks`, `features/*/api`, `hooks/`, `components/providers.tsx` and `lib/cache-graph.ts` are
lint errors (`eslint.config.mjs`). `__tests__/lint-rules.test.ts` lints one violating fixture per
rule, so a rule that stops reporting fails the test suite.

**Pending writes.** `useInvalidate` returns a promise and a mutation returns it from `onSuccess`, so
`mutateAsync` resolves only once the invalidated queries have new data. A fire-and-forget
invalidation ends the write a whole round-trip early: the caller drops its spinner, closes its dialog
or clears its draft, and the screen sits on the old rows with nothing saying it is still working - the
pause reads as the app freezing, not as it loading. The one caller that may drop the promise is
`useDeadlineRefresh`, a timer nobody is waiting on.

Shared code comes in by its real package name, exactly as `apps/api` does it (see
[`architecture.md`](../../../docs/architecture.md) §3.2). `apps/web` therefore goes through the
package's **build**: the `exports` map resolves the runtime condition to `dist/*.js`, so a change in
`packages/shared` is invisible until it is rebuilt (rules: [`shared.md`](../../../.claude/rules/shared.md)).
`@/*` is the app's own alias and is unrelated; it is declared twice, in `tsconfig.json` and
`vitest.config.ts`.

### The API boundary

`apiFetch` does three things so no one else has to: it prefixes `FETCH_API_URL`, unwraps the
backend's `{ data }` envelope (with `204` returning `undefined`), and turns any error status into an
`ApiError` carrying the backend's **Vietnamese** message.

A URL the browser follows by itself (the Discord login link) takes `PUBLIC_API_URL` instead, never
`FETCH_API_URL`: under the Docker `dev` profile the latter resolves, on the server, to a host only
the containers can reach, and a Server Component would render it straight into the page.

**Render that message as-is.** The backend writes error text meant for the user; re-wording it in
the UI just creates two vocabularies for the same failure.

### Server actions and the admin token

The session lives in **httpOnly cookies**, so client JavaScript cannot read the access token and
cannot set an `Authorization` header. Any call that needs admin rights therefore runs on the server:
a `"use server"` module in `features/<feature>/api/` builds the header with `authHeader()` from
`features/auth/server` and calls `apiFetch` with it attached — `members-api.ts`,
`attendance-api.ts`, and the settings/team-builder equivalents all follow this shape.

`authHeader` lives beside `getAccessToken` in `features/auth/api/session.ts`, one copy for all four
features. Each of those files used to hold its own, justified in a comment by "a `"use server"` file
may only export async functions" — but the restriction is on what a `"use server"` file *exports*,
not on what it may import: `session.ts` carries `import "server-only"` and no `"use server"`, which
is how `getAccessToken` always travelled. The 401 it throws is the sentence the UI shows verbatim,
and `features/auth/api/__tests__/auth-header.test.ts` pins that wording and the status.

**A cookie write followed by a reload is a Route Handler, not a Server Action.** Next re-renders the open page after a Server Action sets or deletes a cookie and streams the result back in the action's response (`node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`, "set or delete a cookie in a Server Action"). `useSwitchGuild` reloaded the page the moment the action's value arrived; in production the render was slow enough that the reload cut the stream off, the browser logged `TypeError: Error in input stream`, and Next showed its global "This page couldn't load" screen until the reload landed. `POST /chon-bang` answers 204 with no stream, so there is nothing to cut off. Decision: `docs/decisions/federation.md`, 2026-12-20.

**A Server Action returns a rejection; it never throws one.** In a production build React sends the
client only a digest for an error thrown by a Server Action, and the client rebuilds a bare
`Error` carrying React's minified code 441: the backend's Vietnamese sentence and its status code are both gone. A thrown 401 is then no longer a 401 to
`isSessionExpired`, and the 409/412 branches of the formation drafts never run - all of which pass in
development, where the message does survive. Next's own advice is to "model expected errors as return
values" (`node_modules/next/dist/docs/01-app/01-getting-started/10-error-handling.md`).

So every action wraps its API call in `toActionResult` (`lib/action-result.ts`), which turns an
`ApiError` into `{ ok: false, message, statusCode }`; the hook adapts it back with `fromAction`
(`mutationFn` / `queryFn`) or `unwrapAction`, which rethrows a real `ApiError`. Nothing past the hook
changes. Only `ApiError` is caught: any other error is a bug and must still reach Next's server log.
`apiFetch` turns a dropped connection into an `ApiError` 503 for the same reason.

**Every write path hands a failure to `recoverSession` before showing it.** `useSessionRecovery`
(`hooks/use-session-recovery.ts`) turns a 401 into `router.refresh()`, which is the only way the
cookies get renewed - a Server Action cannot write them, so a press that failed on an expired token
fails forever otherwise. A status that would fail again anyway (403, 409) is the call site's own
business.

It returns `true` when it took charge, and the call site must not show its own message on top -
"phiên đã hết hạn" beside "phiên vừa được làm mới" contradicts itself. A site holding the message in
local state gates it on that return value (`if (recoverSession(error)) return;` in
`attendance-grid`, `member-attendance-card`, `mutation-form`). `use-formation-draft` derives its
message from `saveMutation.error` instead of storing it, so it cannot early-return: it filters the
401 out of `saveErrorMessage` with `isSessionExpired` and calls `recoverSession` unconditionally.

### The session

The API signs an access token (1 day) and a refresh token (1 week); both are stored in httpOnly
cookies. `proxy.ts` runs before every page request and does two things:

- **Renews the pair** when the access token has expired but the refresh token has not. The proxy is
  the only place in Next.js that can write cookies for an arbitrary request, which is why refresh
  cannot live in a Server Component. It writes the new tokens onto both the request (so this
  render sees them) and the response (so the browser keeps them).
- **Redirects anonymous visitors** to the login page or, at the root, the landing page.
- **Sends a signed-in visitor at `/dang-nhap` on** to its `redirect` target (through `safeRedirect`).
  The Discord bot's "Mở website" button routes every member through that page, and only the proxy
  can answer it with an immediate 307.

The proxy does not judge management routes: the token's role can be a day old, so a Member promoted
since would be turned away. Hiding a nav link is cosmetic. Real enforcement is a `getActor()` check
inside each management page's server component (role and Grants from `/auth/me`), plus the guards on
the API. A new management route needs both.

Reading that cookie makes every route dynamic, and Next prefetches a dynamic route only up to its
nearest `loading.js`. `app/loading.tsx` is that boundary for the whole app: without it a nav click
waits for the full server render before the page changes, which in production reads as a dead click.

The cost: a `redirect()` or `notFound()` thrown in a page under that boundary is streamed after a
`200` and the skeleton, not answered with a 307 or 404. That is accepted for the Capability redirects
and for `notFound` in the `[id]` routes, which only reach someone without a Grant or holding a dead
link. A redirect that most visitors hit belongs in `proxy.ts`, as the login page's does.

The root boundary is also the first one a prefetch meets, so a `loading.tsx` nested in a route (the
login or landing page, say) is never prefetched: the click shows the root shell, and the nested one
only appears after it. Checked on a production build: with `app/loading.tsx` present the prefetch of
`/trang-chu` carried the root shell, and with it removed the route's own. A page whose shape differs
from the root shell therefore shows a brief mismatch; that is accepted.

### Time and deadlines

The week boundaries, the Saturday 22:00 rollover and every deadline rule are **the backend's
business** (`apps/api/src/modules/battle-sessions/session-schedule.ts`, summarised in
[`architecture.md`](../../../docs/architecture.md) §6). The frontend only mirrors the
`isAttendanceClosed` flag the API sends, to grey out a locked column, and re-checks it on a timer
(`use-deadline-refresh`) so a column locks without a reload.

**Never re-derive a schedule rule on the client.** Two implementations of one rule drift, and the
one the user sees would be the wrong one.

The one rule the settings form does evaluate locally - the deadline cap in `session-form-dialog` -
is not a second implementation: it calls `isWithinDeadlineCap` from `@guild/shared/lib`, the same
function the API validates with, and prefills the field with `deadlineCapFor` (11:00 on the match
day) from the same file. The server still decides; the local calls only prefill the field and show
the error before a round-trip.

---

## 5. Components

Rules: [`components.md`](../../../.claude/rules/web/components.md).

Three layers, with a strict rule between them:

| Folder | What it is | Rule |
|---|---|---|
| `components/ui/` | Stock shadcn components | **shadcn CLI output.** Add with `pnpm dlx shadcn@latest add <component>`; edit in place only for an app-wide change, wrap in `components/shared/` for a one-feature variant |
| `components/shared/` | Cross-feature wrappers and the app shell | Where a variant or a convention lives |
| `features/*/components/` | Screens and their parts | Feature-owned, not importable from elsewhere |

Everything in `components/ui/` comes from the shadcn CLI in its **Base UI flavour**
(`components.json` → `style: "base-nova"`, `iconLibrary: "lucide"`) — no Radix, no hand-written
primitives. Need a variant? **Wrap it in `components/shared/`** instead of editing the generated
file, the way `status-badge.tsx` composes the stock `Badge` with semantic tones. That way
regenerating a component never eats a local change.

Current shared building blocks: `action-buttons`, `confirm-delete-dialog`, `date-range`,
`error-state`, `guild-class-filter-select`, `guild-class-icon`, `main-nav`, `mutation-dialog`,
`mutation-form`, `mutation-pending`, `page-size-select`, `password-input`, `query-boundary`,
`roster-filter-bar`, `session-label`, `site-header`, `status-badge`, `status-icon`, `toast`,
`table-pagination`, `table-pagination-bar`, `table-skeleton`, `unsaved-changes-bar`,
`mobile-tab-bar`, `nav-items`, `quantity-field`.

`quantity-field` exists because a `type="number"` input turned a cleared box into 0. It keeps the
text as typed and lets native validation block the submit.

### The query group of a screen

A screen does **not** combine its queries by hand. `combineQueries` (`lib/query-group.ts`) is the one
place that says the three rules: `isPending` is `some`, the error shown belongs to the **first**
failing query in the array, and retry refetches **all** of them. Put the query the screen exists to
show first in the array — it is the one blamed when several fail. A group of one is fine
(`members-panel`): it costs nothing and keeps every screen branching on the same shape.

The fallback sentence stays per screen (`"Không tải được lịch đánh."`), because each one names what
actually broke. It only ever appears for a failure that carries no message meant for a user — an
`ApiError` always wins, and its Vietnamese message renders verbatim.

The branch order is fixed: **error → loading → content**. A group where one query failed while
another is still running must show the failure, not a skeleton that will never finish.
`QueryBoundary` (`components/shared/query-boundary.tsx`) is where that order is written down; it is
presentational only, so each screen keeps its own Card or table chrome around it.

Use `QueryBoundary` when the content does **not** need TypeScript narrowing out of the pending
branch — its children are built even while the skeleton shows, so data is read as `?? []` at the
query boundary (`members-panel`, `settings-screen`). When the content downstream relies on that
narrowing, keep the early returns and use `combineQueries` alone (`team-builder-screen`, the three
attendance components) — the alternative is `?? []` scattered through the component.

### Filtering a roster list

"Tìm theo từ khoá và lưu phái" is said once, in `matchesRosterFilter`
(`lib/roster-filter.ts`). The keyword matches on the **name only** — both sides lowercased,
Vietnamese diacritics left alone — and an empty `guildClasses` array means every class. The in-game
id is deliberately not searched: no list displays it, so a match on it looks random to the person
typing. Several screens use it and none of them owns it, which is why it sits in `lib/` and not in
a feature. It stays out of `packages/shared`: that package holds shapes that cross the network, and
this filter never leaves the client.

A screen that also needs the *widget* uses `RosterFilterBar`
(`components/shared/roster-filter-bar.tsx`) — every one of them does. It is controlled — `value` /
`onChange` / `idPrefix` — and deliberately knows nothing about where the state lives: a scoped
Zustand store (attendance), an unscoped one (team builder) and a plain `useState` (members, the cat
race roster checklist) are all adapters at the call site, because the filters have different
lifetimes. Do **not** merge them into one store.

`layout` is the one prop that varies the rendering, and it varies *only* the arrangement: `stacked`
(default) is the two-column row with visible labels, `inline` is the compact row members puts beside
its create button, with the same labels turned `sr-only`. A real difference in *content* still stays
outside the component — the create button is members' own JSX, not a prop.

**A table's filters sit in the header of the table's own card**, never in a card of their own
above it: `attendance-filters` in the attendance grid, `attendance-history-filters` in the history
table. A filter that acts on a whole page (the history screen's week and battle day) stands above
everything it acts on, in its own card (`attendance-history-scope`).

A screen that stacks several filters ends its bar with **one "Xoá bộ lọc" button that clears all of
them in a single store write** — `attendance-history-filters` is the worked example, resetting the
roster filter, the presence and the session at once. The button is always rendered and `disabled`
while nothing is set: one that appears and disappears makes the card change height as soon as the
first filter is typed. Whether the roster
half counts as set is `isRosterFilterActive` (`lib/roster-filter.ts`), which trims the keyword for
the same reason `matchesRosterFilter` does — a box holding only spaces filters nothing. A filter
whose value no longer resolves (a session since deleted) is **not** counted: it already reads as
"Tất cả" on screen, so there is nothing to clear.

Below that sits the per-control X, `FilterClearButton` (`components/shared/filter-clear-button.tsx`),
laid over the right end of a single control and rendered only while that control holds a value. Two
rules come with it: **nothing already on screen may move when the X appears**, and the caller
**moves focus back to the control** after clearing, because the button removes itself and focus
would otherwise fall to the body.

The first rule is not the same instruction on both control shapes. On an `Input`, `padding-right` is
where the text stops, so the box holds a constant `pr-10` whether or not the X is there. On a
`SelectTrigger` it is **not**: the trigger's `pr-2.5` is where its *chevron* stands, and widening it
drags the chevron inwards and leaves an empty strip along the right edge. The room comes off the
value instead — `*:data-[slot=select-value]:mr-9`, the same selector shape the trigger already uses
for `line-clamp-1`.

On a select the X never goes through `FilterClearButton` directly — `ClearableSelectTrigger`
(`components/shared/clearable-select-trigger.tsx`) is the trigger every filter select uses, and it
owns the `relative` wrapper, the widened padding and the focus hand-back. The X is a **sibling laid
over** the trigger, not a child of it: the trigger is a button, and a button inside a button is
markup the browser reshuffles.

**Never centre an overlaid `Button` with `-translate-y-1/2`.** `Button` already owns
`--tw-translate-y` for its press effect (`active:not-aria-[haspopup]:translate-y-px`), so the
centring transform is thrown away the instant the pointer goes down: the button drops by half its
own height, the pointer ends up outside it, and the browser never fires `click` — it reads as "I
have to press it twice". Centre it with a flex wrapper instead (`absolute inset-y-0 right-* flex
items-center`), the way `password-input` holds its eye and `filter-clear-button` its X.

### Writing through a dialog

A dialog whose job is one write does **not** spell the protocol out again. Five rules live in
`MutationForm` (`components/shared/mutation-form.tsx`): the error resets before sending, the caller
is told to close only on success, a failure keeps the dialog up, the sentence shown is the thrown
`Error`'s own `message` — an `ApiError` carries the backend's, a client-side check throws its own —
with the per-dialog `fallbackError` left for what carries no sentence, and the confirm button locks
and swaps to `pendingLabel` while the write runs. The form holds its **own** pending flag rather
than taking one, because a screen with two mutations would otherwise fold them per caller.

Two more rules are the dialog's, not the form's, and live in `MutationDialogShell`
(`components/shared/mutation-dialog.tsx`): a close requested while the write is in flight is
ignored, and the body mounts only while open. The form reports its pending flag up through
`MutationPendingContext` — the shell is the only piece holding `onOpenChange`.

Which of the two you reach for depends on the body:

- Body with no state of its own → `MutationDialog` (shell + form in one), or `ConfirmDeleteDialog`
  for a deletion, which is the same thing with the destructive button, the bin icon and a "Huỷ"
  button beside it.
- Body holding state that must be clean on every visit (the member and session forms) → build the
  two halves yourself: `MutationDialogShell` outside, `MutationForm` in a child component. The
  child remounts on every open, so its fields reset without a line of code saying so.

The caller says *what* is written (`run`, an `async` function) and what it *looks like*
(`children`, the labels). `run` returns a promise and takes no callbacks: work that must follow a
successful write is `await`ed inside `run` itself, in plain order.

---

## 6. Display conventions

System-wide, so screens look like one app. Rules: [`display.md`](../../../.claude/rules/web/display.md) for the palette, page
header, state icons, charts, control sizes and phone layout (through "Phone layout"), and
[`interaction.md`](../../../.claude/rules/web/interaction.md) for everything from "Touch has no hover" on. Headings here and
there share names. A new convention goes in the rule file; its reason goes here.

### Palette roles

[`docs/design-direction.md`](../../../docs/design-direction.md) is the brief; the tokens live in
`app/globals.css`, once under `:root` (light, the default) and once under `.dark`. Every colour has
one job, the same in both themes:

| Token | Job |
|---|---|
| Neutrals (`--background`, `--card`, `--border`, `--muted-foreground` …) | Surfaces and text. One hue per theme for every grey - warm 80-85 on light, navy 262 on dark - never mix the two within a theme. `--background` stays clearly darker than `--card` in both. |
| `primary` (navy) | Primary actions, selected tabs, a battle's name (`SessionLabel`). |
| `jade` | The accent: current page in the nav, focus ring (`--ring`), the guild seal, the page divider's diamond, hover edge of the session cards, and the fill of the header's login button - a visitor's one action. |
| `gold` | Important highlights only: the formation banner's frame, the login ornament, the sheen crossing the header's login button on hover. Never a state. |
| emerald / `destructive` / amber | Attendance state only: "Có" / "Không" / not answered yet. Never decoration. |

Gold and amber stay apart by saturation: amber is a vivid state colour, gold a muted accent.

### Themes → tokens only, switched by next-themes

`ThemeProvider` (`components/providers.tsx`) puts `.dark` on `<html>`; light is the default and the
operating system's preference is ignored. The picker is `ThemeSwitch`
(`components/shared/theme-switch.tsx`), a round icon button right of the brand in the header, shown
signed in or out. The sun and the moon share one spot and swap by turning and scaling. It is one of
the few in-place transforms (see `interaction.md`, Motion), kept because the turn is what shows the
switch changed state. It animates only after the first click, so a stored dark theme never spins in
on page load.

- **A colour comes from a token**, so it follows the theme on its own. A literal colour is only for
  something that must look the same in both: the scrims and white text on a picture, the attendance
  state colours, a guild class's colour (`lib/guild-class.ts` mixes it against `--card`).
- **The cat race stage is a fixed palette** (`--stage-*` in `globals.css`, `lib/stage-palette.ts` for
  its canvases): a dusk scene that looks the same in both themes, like the other things in this list.
- **A `dark:` variant is a last resort** - a token that fits both themes is the fix.
- **The header and the phone's tab bar carry `className="dark"`** in both themes, which scopes the
  dark tokens to their subtree (`.dark {}` and the `dark` variant match any ancestor, not only
  `<html>`). They add `text-foreground` too: `color` inherits from the body as a resolved value, not
  as the variable. Menus they open portal to `<body>` and follow the page's theme.
- The toaster follows the theme through `useTheme()` (`components/ui/sonner.tsx`).

**Team columns** (`lib/team-color.ts`) tint the same palette rather than
bringing hues of their own: teams 1-5 jade, 6-7 the warm neutral, 8 navy, 9-10 gold. The header
sits at `/15` to `/30`, the border a step stronger, the surface at `/5` to `/10`, and the text is
always `foreground`.

### A field's heading → `FieldLabel` when editable, `FieldCaption` when not

Both live in `components/shared/field-label.tsx` and render the same typography and icon size, so a
form reads the same whether or not a field can be edited.

- **`FieldLabel`** is a real `<label htmlFor>`. `htmlFor` is required by the type, and the id it
  names must exist on the control; for a `Select`, that is the trigger's `id`.
- **`FieldCaption`** is a `<span>`. Use it for a value the user cannot change (the fixed guild-war
  deadline, the computed match count).

Never give a `<label>` to a field with no control: it announces a control that is not there, and
`getByLabelText` then finds a heading no one can operate.

### Page header → `PageHeader` on its banner

Every page but the tactic page (below) opens with `components/shared/page-header.tsx`
(`<PageHeader banner title description? actions? isPlainOnPhone? />`): a `rounded-container` banner holding
the page's scene, the page's one `<h1>` in `font-heading` (Playfair Display), white on the scene, an
optional one-sentence description, page-wide controls at the bottom right (the team builder's week
picker), and the `OrnamentDivider` (a hairline with a small jade diamond, `surface="image"`) closing
the block. A section title inside a card is an `<h2>`; it goes through `SectionTitle` (`components/shared/section-title.tsx`): a `font-heading` `<h2>` over a brush-stroke `OrnamentDivider` (`stroke="brush"`), so Playfair Display marks every title and the body stays Be Vietnam Pro.

- **One compact banner height** (`min-h-24`, `sm:min-h-28`, `lg:min-h-32`) for every page, the cat
  race pages included. The first redesign pass made it tall and cinematic (up to `lg:min-h-60`, a
  `lg:text-5xl` title); it pushed each page's tools below the fold and drew the eye away from them,
  so it came back down. The title is `text-2xl`, `sm:text-3xl`. The scene
  wrapper carries `animate-drift` (`--duration-drift`, 9s): one slow settle from a slight zoom,
  transform only, `backwards` and ending on `transform: none`, never repeated. Reduced motion
  collapses it to its final frame.
- **`isPlainOnPhone`** goes further: below `sm` the scene, scrims and divider are hidden and the
  title and description read as plain text on the page. Only the attendance page and its history
  set it; a new page asks first. The picture is still requested on a phone (`preload`), because CSS
  cannot stop a download.
- **`banner` is required** and names an entry of `PAGE_BANNERS` (`lib/page-banners.ts`): the
  picture, the `objectPosition` that crops the game's logo out of the strip on a wide screen, and
  the `tint` shown while it loads. A new page adds its scene there; the pictures live in
  `public/img/bg/`.
- **Two scrims** (rising from the bottom, and from the left) sit between the picture and the text,
  so white text reads on a night scene and a daylight one alike. No text goes on a picture without
  them.
- **`BannerImage`** draws the picture: `next/image` with `fill` and `preload`, transparent until
  `onLoad`, then an opacity fade over the tint. The login page's full-screen backdrop
  (`LOGIN_BACKDROP`) uses it too.
- **One exception: the tactic page (`/chien-thuat/[id]`)** opens with `TacticHeader`
  (`features/tactics/components/tactic-header.tsx`) instead - one plain line, `← Chiến thuật / <name>`,
  with the name as the `<h1>` after the trail. It is a drawing tool, and the banner spent the top of
  the screen on decoration before the map. A new page does not follow it; a new tool page asks first.
- **Pictures stop at the header.** Tables, the formation grid and forms stay on plain surfaces.
- **Every picture is credited once, in `SiteFooter`** (`components/shared/site-footer.tsx`, in the
  root layout, so the public login page carries it too). Another scene from the game needs nothing
  more; a picture from any other source adds its credit to that line.

`font-heading` is for headings only: `PageHeader`, the guild name (`site-header`, login page), the
formation banner, and `DialogTitle` (shadcn wires it there). Everything else stays Be Vietnam Pro.
The guild's mark is `GuildSeal` (`components/shared/guild-seal.tsx`), in two named sizes like
`SessionLabel`.

### Binary state → an icon, never words

Any column or card showing a **Có/Không, Đạt/Không, Bật/Tắt** style state uses a coloured round
icon, not text:

- **success** → green tick (`Check`, emerald background)
- **danger** → red cross (`X`, destructive background)

Use **`components/shared/status-icon.tsx`** (`<StatusIcon tone label />`). `label` is required — the
icon has no visible text, so it is the only thing a screen reader gets.

The glyph is a default, not a rule: a domain with a mark of its own passes `icon` and keeps the tone.
Attendance does — a recorded "Có" is the emerald circle with the **`Swords`** of a battle, "Không" the
red cross — through `features/attendance/components/attendance-status-icon.tsx`
(`<AttendanceStatusIcon isPresent />`), which is what the attendance grid (`attendance-row`,
read-only cells) and the history table (`attendance-log-table`) render. Reading a row and pressing a
button then use one vocabulary: swords means "đi đánh" everywhere on the screen.

**The admin grid presses the icon itself.** In `attendance-row` an admin's cell is a round button
holding the same status icon, so its answer reads without a hover (a touch screen has none).
Pressing it moves the answer on - unanswered → "Có" → "Không" → "Có"; there is no way back to
unanswered, since the API has one write per cell and no delete. The moves collect in one draft over
the whole grid (`clickCell`, `features/attendance/lib/grid-draft.ts`); a changed cell shows the
draft's answer inside a `primary` ring, and the grid's `UnsavedChangesBar` ("N ô đã đổi · Huỷ · Lưu")
writes them all at once. A partial failure keeps only the failed cells in the draft.

The member card (`member-attendance-card`) answers the same two questions with the same two marks,
as full `Button`s: a member sees their own day tiles and has room for the words, where the admin grid
has one narrow column per day. A member gets **both**, in that order — the card they answer in, then
the same guild-wide grid an admin sees, its cells drawn as marks rather than buttons
(`AttendanceGrid isAdmin={false}`), so reading what everyone else picked never means being able to
edit it. The picked side is filled - emerald for "Có", destructive for "Không"
— and the icon becomes a `Spinner` while that answer is being written.

A member's tile **carries its own answer in its surface**: emerald for "Có", `destructive` for
"Không", amber while the day is still unanswered — the one tone with no token in the design system,
because "still waiting for you" is neither a success nor a failure. The border takes the tone at full
strength, the background at `/5`: a week of tiles is a lot of surface, and a fill as strong as the
border would drown the text and the buttons on it.

The answer owns the whole tile, which is why an answering tile does **not** call `sessionTintClass` —
a Guild War is still named there by `SessionLabel`'s swords. An account with no character linked has
no answer to show, so its tiles are read-only and take the tint instead.

The member card is also **the week's schedule** ("Tuần này của bạn"): there is no separate timeline.
Its header names the character and the week (`DateRange`), then says what is left to do - "Bạn còn
**N trận** chưa điểm danh" (`countUnanswered`: open battles without an answer) or "Bạn đã điểm danh đủ
tuần này". Each tile (`grid gap-2 sm:grid-cols-2 lg:grid-cols-3`) carries the battle, its subtitle,
`SessionDeadline` and a "Còn hạn / Đã khoá" badge, then the answers. The answers close the tile,
"Có" above "Không", each the full width of the tile - the widest possible target on a phone, and two
equal buttons whose words are not. `mt-auto` on their column pins them to the bottom, so a longer
subtitle cannot leave one tile's answers higher than its neighbour's.

The absence reason under a "Không" (`absence-reason-input`) is saved by Enter or by its own small
"Lưu", never by blur. While its text differs from the stored reason it shows that "Lưu" and a
"chưa lưu" note, so clicking away never reads as saved; with nothing changed, Enter sends nothing.

> Not to be confused with `status-badge.tsx`: a badge **has words** and is for descriptive labels
> ("Đã khoá" / "Còn hạn" on a member card tile), not for binary state.

### Guild class → an icon with a tooltip

Class names are long and every table is narrow, so a character's class always renders as
`components/shared/guild-class-icon.tsx`: an avatar image with the class name in a tooltip and in
the image `alt`.

Inside a chart's SVG that avatar cannot be used; the tick draws the same image directly — see "A
count broken down by answer" below.

**A class also has a colour**, the one the guild already uses in game: `GUILD_CLASS_COLOR` in
`lib/guild-class.ts`, beside the images. `guildClassSurface(guildClass)` returns the inline
`borderColor` and `backgroundColor` a card takes to show whose class it is — the team builder's
`member-card.tsx` is the worked example. Two rules go with it:

- **Inline styles, not Tailwind classes.** The colour comes from data, and a class name assembled at
  runtime is not in the stylesheet Tailwind generates.
- **The surface is `color-mix`ed against `--card`, never a second hard-coded pastel**, so one value
  per class covers both themes. A colour that means "something is wrong" still wins: a member card
  with a warning keeps `border-destructive` and takes only the tint.

The images live in `public/img/` and are mapped in `lib/guild-class.ts` — they are a web asset, so
the mapping stays on the frontend while the enum itself comes from `@guild/shared/enums`:

| Class | Image |
|---|---|
| Cửu Linh | `/img/cuuLinh.png` |
| Huyền Cơ | `/img/huyenCo.png` |
| Huyết Hà | `/img/huyetHa.png` |
| Long Ngâm | `/img/longNgam.png` |
| Thần Tương | `/img/thanTuong.png` |
| Thiết Y | `/img/thietY.png` |
| Toái Mộng | `/img/toaiMong.png` |
| Tố Vấn | `/img/toVan.png` |

### A battle → the swords icon and the primary colour

Four screens show a battle by name, and all four recognise the Guild War the same way:
`components/shared/session-label.tsx` is where that is written.

- `SessionLabel` is **one inline row** — the `Swords` icon when `isGuildWar`, `text-primary`, the
  backend-built `label`, in that order. `size` is `"sm"` (`size-3.5`, a narrow cell: the attendance
  column head, a team builder tab) or `"md"` (`size-4`, a list row: the member card, the settings
  schedule). Two named values, not a free `className` — a third size means adding a value here, not
  a class at the call site.
- `SessionDeadline` is the whole `Hạn chót: …` line, wrapper class included. Only the member card's
  tiles and the settings row show it. While the battle is open it adds "· còn N ngày / giờ / phút"
  (`DeadlineCountdown`, from `timeLeft` in `lib/time-left.ts`): the phrase keeps its own clock and
  ticks once a minute, so nothing around it re-renders, and under a day left it turns semibold
  `primary` (amber is "not answered", red is "Không"). The lock is still the API's
  `isAttendanceClosed`; a client clock already past the deadline reads "sắp khoá", never "đã khoá".
- `sessionTintClass(isGuildWar)` returns `border-l-4 border-l-primary` for the Guild War, to be
  merged into whatever frame the screen already draws. It is an accent edge, not a wash: a
  `primary/5` ground read as muddy grey on cards and tiles in both themes, and an edge survives any
  surface (card, inset tile, settings row) unchanged.

What the module deliberately does **not** hold: the frame, the spacing, and the subtitle. The four
screens stack a battle four different ways, so the subtitle stays with each of them and keeps its own
typography; the text itself is shared through `getSessionSubtitle`
(`features/attendance/lib/session-subtitle.ts`), which is attendance domain logic and stays there.

Marks that belong to **one** screen go through `children`, rendered after the label in the same row:
the settings row's "Bang Chiến" badge, the team builder tab's lock icon and unsaved-changes dot.

`label` is built by the API (`architecture.md` §5 — never stored). Never assemble a battle's name on
the frontend.

**The one exception is a headline that cannot take `label`**: the team builder's formation banner
(`features/team-builder/components/formation-banner.tsx`) needs `BANG CHIẾN 20:30 03/09`, while
`label` reads `Thứ 3 · 20:30` — a different shape, not a different name. It composes the line in
`features/team-builder/lib/banner-title.ts` from `sessionKindLabel(isGuildWar)`, which lives in
`session-label.tsx` beside the icon and the tint so the two words cannot drift from them, plus
`formatTime`/`formatDayMonth`. A screen wanting a battle's name still takes `label`; only a headline
of a fixed shape composes one, and it composes it out of these pieces.

**A screen that puts `SessionLabel` on a `primary` surface has to invert it.** The Guild War's
`text-primary` *is* that background, so the label disappears — `session-tabs` adds
`data-active:*:text-primary-foreground` to the selected card to flip its whole content back.

### A count broken down by answer → a stacked horizontal bar

Counts are shown as `components/ui/chart.tsx` (shadcn's recharts wrapper), never as a hand-rolled
`div` with a percentage width: the tooltip, the legend and the theme-aware colour variables come with
it. The attendance history dashboard
(`features/attendance/components/attendance-summary-card.tsx`) is the worked example — one card per
battle day, one horizontal bar per guild class, three stacked segments.

- **The segments reuse the answer tones of the member card**: emerald for "Có", `destructive` for
  "Không", amber for "Chưa điểm danh". A chart is read by colour alone, so the fills are at full
  strength — the tile's `/5` exists because a tile is a whole surface, a 16px band is not.
- **The colours are declared once, in the chart's `ChartConfig`**, which `ChartStyle` turns into
  `--color-<key>` variables per theme; a `<Bar>` takes `fill="var(--color-co)"` and nothing else.
- **Every card on a screen shares one X domain** (`maxClassSize` in
  `features/attendance/lib/attendance-summary.ts`). Left to itself recharts scales each chart to its
  own data, and two bars of the same length would then mean two different numbers.
- **Counting is a pure function in `lib/`, never inline in the component** — `summarizeByClass`
  returns all seven classes in `GUILD_CLASS_OPTIONS` order, zeroes included, so the rows never
  reshuffle as answers come in.
- **The Y axis names a class the way §6 already does — by its icon.** A recharts tick lives inside
  the chart's SVG, where `GuildClassIcon`'s `Avatar` is not valid content, so the tick draws the same
  `GUILD_CLASS_IMAGE` entry as an SVG `<image>` clipped to a circle, with the class name in a
  `<title>` in place of the avatar's tooltip and `alt`. It sits on an opaque `card` disc with the
  standard border: the images are transparent PNGs and would otherwise lose their edge on the Guild
  War card's tinted surface.
- **A chart follows the page-wide week and session pickers only, and counts the whole guild.** The
  filters on people - search, class, answer - narrow the history table and sit in that table's card
  header (`attendance-history-filters`), while the week and the battle day stand above both
  (`attendance-history-scope`): class and answer are the chart's own axes, and a filter placed
  above a chart that ignores it reads as a bug.

### Control sizes

One scale for every control, written in `components/ui/` and nowhere else:

- **Button** — `default` `h-10`, `lg` `h-11`, `sm` `h-9`, `xs` `h-7`; the icon sizes are
  `size-10 / 11 / 9 / 7`.
- **Input, Textarea, SelectTrigger** — `h-11` (`SelectTrigger size="sm"` is `h-9`), `text-base`.
- **Label, `Select` and `DropdownMenu` items, `TabsTrigger`** — `text-base`; `TabsList` is `h-11`.
- An icon inside a control is `size-4.5`; only the `xs`/`sm` sizes drop to `size-3.5 / 4`.
- **Below `sm` nothing is under 44px:** `sm` and `xs` take `max-sm:h-10`, `icon-sm` and `icon-xs`
  take `max-sm:size-10`, `TabsList` takes `h-12` (its tabs sit inside a 3px padding). A small size
  is for a dense row on a desk screen; on a phone it would be a target a thumb misses.

One exception: the settings tab strip stacks each trigger's icon over a short name below `lg`, so
its `TabsList` drops `h-12` for `h-auto` and sizes to its content, still above the 44px floor.

A screen that needs something smaller takes the existing `sm`/`xs` variant — never a hand-written
`h-*`. Changing the scale means editing `components/ui/`: it is a design token, not a variant to be
wrapped in `components/shared/`.

### Phone layout

The app is used on phones first - members open it from a Discord link. What it must hold:

| Group | Width x height (CSS px) | Bar |
|---|---|---|
| Phone, portrait | 360-430 wide; 420x930 is the reference, 360 the floor | Every page works well |
| Phone, landscape | 640-932 wide, 360-430 tall | Nothing overflows or hides content |
| Tablet, portrait | 768 | Nothing overflows |
| Below 360 | 320 | The layout does not break |

- **The root font is 115% below `sm`, 120% from `sm`** (`globals.css`). At 120% a 420px phone laid
  out like a 350px one. 115% is the lowest step that keeps `h-10` at 44px (`--spacing` is 0.24rem in
  this app, not Tailwind's 0.25) and a `text-sm` field at 16px, below which iOS zooms in on focus.
  Media queries read rem at the browser's default size, so the scale moves no breakpoint.
- **44px is the touch target floor below `sm`.** The control scale carries it: below `sm` the `sm`
  and `xs` buttons grow to `h-10`, `icon-sm` and `icon-xs` to `size-10`, and `TabsList` to `h-12`
  (see *Control sizes*). A hand-made control (the attendance grid's cells) takes `size-10` itself.
- **The page never scrolls sideways.** A wide table scrolls inside its own container; a row of
  controls stacks or shortens its labels below `sm`. The settings tabs do it below `lg`, because
  four full names need about 940px (they keep the full names as `aria-label`).
- **A grid that gets its columns from a breakpoint also writes `grid-cols-1`.** An implicit column
  is as wide as its longest unbroken text (a Discord channel name, a prize name), so it widens the
  page past the phone, and `truncate` inside it never applies.
- **A short screen** (`max-height: 500px`, a phone turned sideways) **does not pin the header**:
  pinned, it and a save bar took 40% of the height. The save bars stay pinned.
- **A dialog scrolls inside itself** (`max-h-[calc(100dvh-2rem)]` in `components/ui/dialog.tsx`), so
  its footer stays reachable on a landscape phone. `dvh`, because the browser's address bar changes
  the height.

### Touch has no hover

What a user needs in order to understand a screen or to act on it must be visible without hover:

- A warning, the reason a button is disabled, the state of an unsaved field: in words, next to what
  it is about.
- Text cut short (an absence reason): a tap opens a `Popover` with all of it.
- A tooltip only repeats what can already be found another way (the guild class icon, see below).
- `title=""` never carries information: a touch screen has no way to show it.

### A clickable element → the pointer cursor, from `globals.css`

Tailwind's preflight leaves `button`, `summary`, `select` and the ARIA roles that act like buttons
(`button`, `tab`, `option`) on the default arrow, so a clickable surface reads as text until someone
remembers `cursor-pointer`. One base rule in `globals.css` gives them all the pointer instead —
**never repeat `cursor-pointer` at a call site.** A disabled control is excluded from the rule and
keeps the arrow: it cannot act, so it reads as the inert text it behaves like, and no
`disabled:cursor-*` is needed either. A `div` given a click handler is not covered, which is the
point: make it a `button`.

### A row that opens a page → the whole card is the link

A list row whose name links somewhere makes the *whole* row that link, not the few words of the name:
a card-sized target is what a pointer aims at, and a 2mm-tall name is not. The tactics list
(`features/tactics/components/tactic-card.tsx`, a grid card) is the worked example:

- **One stretched link, not a clickable `div`.** The `Link` keeps the name and adds an
  `absolute inset-0` span over the `relative` card, so the hit area grows while the row stays a
  single real anchor — right-click, middle-click, keyboard focus and "copy link" all keep working,
  and no `onClick` handler on a `div` has to reimplement them (see "A clickable element").
- **The card carries the feedback**, since the card is the target: `focus-within:ring-3
  focus-within:ring-ring/50` for the ring the link inside it earns, and for a grid card a
  `hover:-translate-y-0.5` lift plus a jade edge that follows the pointer (`useSpotlight` writes
  `--spot-x`/`--spot-y`; `.spotlight-edge` draws it with opacity only). The spotlight follows a mouse or
  pen only (`event.pointerType`) and is off under reduced motion, since a finger has no hover. A leaf card in a grid takes
  `rounded-inner`, the container radius being too round at that size.
- **Row actions sit above the overlay** — `RowActions` takes `relative`, so edit and delete keep
  taking their own clicks instead of navigating.

### The surface behind a hovered or selected control

**A bordered control carries `bg-card`, never a transparent fill.** `--border` and `--background`
sit half a step apart in the light theme, so a transparent control standing on the page plane — the
team builder's week picker is the only one that does — shows neither its fill nor its outline. The
white surface is what separates it, exactly as for `Input` and the `outline` Button; the border only
draws the edge. Inside a card the fill is the card's own white, so nothing changes there.

In the current palette `--muted`, `--secondary` and `--card` all sit within a hair of
`--background`, so `bg-muted` or `bg-secondary` is all but invisible as the surface of a hover or of
a selected state. The convention:

- **Neutral hover** — `hover:bg-foreground/5` (the `ghost` and `outline` buttons, table rows);
  `bg-foreground/10` while a popup is open.
- **Selected** — a solid `primary` surface with `primary-foreground` text: navy on white in the
  light theme, inverted in the dark one. Both in-page selections follow it: the default
  `TabsTrigger` and the team builder's session cards.
- **Current page in the header nav** - *not* a primary surface: navigation is not an in-page
  selection. The item keeps its ghost button, takes `text-foreground` and a `jade` icon; the 2px
  `jade` bar is one shared indicator that slides to the active link by `transform` alone
  (`main-nav.tsx`: a 1px bar, `translateX` + `scaleX`, measured in a layout effect and again on a
  `ResizeObserver` because labels change width at `lg`). It is placed without a transition on first
  paint, and until it is measured the active link draws its own underline so a server-rendered page
  is never unmarked. Only colour and the bar's transform change, so the row never shifts.
  Each entry is a plain `Link` styled with `buttonVariants`, never a `Button` rendering a link: Base
  UI gives that anchor `role="button"`, and navigation must read as links. From `sm` to `lg` each
  entry stacks its icon over a small name, and up to `xl` the guild's name drops to screen readers:
  side by side the row needs about 850px, so it pushed the avatar off a tablet.
  Below `sm` the header keeps only the seal and the avatar, and the same entries (`nav-items.ts`)
  move to `mobile-tab-bar.tsx`, fixed to the bottom of the screen with a short name under each icon;
  the jade bar sits on its top edge. The bar's height is reserved through `--app-bottom-inset`
  (`globals.css`): the body pads by it and every sticky bottom bar sits above it.
  Entries flagged `desktopOnly` (team builder, tactics) stay off the bar - they need a wide screen -
  and show in the header nav from `sm` up.

`--muted` and `--secondary` still carry *text* (`text-muted-foreground`) and badges; neither is a
surface for signalling state.

**A hovered menu item is `data-highlighted`, never `focus:`.** Base UI marks the item under the
pointer — and the one reached by keyboard — with `data-highlighted`; `:focus` never lands on it. Nor
paint it with `bg-accent`: `--accent` is the exact colour of `--popover` in the light theme, so that
highlight renders nothing at all. `SelectItem` and every `DropdownMenu` item use
`data-highlighted:bg-foreground/5`.

**Hover must skip the selected item.** The selected one already sits on `primary` with inverted
text, so a bare `hover:text-foreground` drags that text back to black and kills the contrast. Always
write `not-data-active:hover:*` (Base UI marks the selected item with `data-active`); for a button,
let the active branch declare its own `hover:`.

### The selected tab → a `primary` surface

`--muted` and `--background` share the same lightness in the light theme, so both `TabsList
bg-muted` and an active tab on `bg-background` sank into the page. The `default` variant of
`components/ui/tabs.tsx` therefore uses:

- **Track** - `rounded-inner border border-border bg-muted/70 shadow-inner` (`dark:bg-foreground/5`).
  On the warm plane a flat tinted track had to be heavy (`bg-foreground/20`) before its fill
  separated from the page; a light `muted` fill with the thin border and an inner shadow reads as a
  recessed channel instead, and the navy pill (with `shadow-md`) sits proud of it.
- **Selected tab** — `bg-primary text-primary-foreground font-semibold`; the rest keep plain
  `text-foreground`. Not `text-muted-foreground`: on that track it measures 3.4:1 in the dark theme,
  and the filled pill already carries the hierarchy without dimming the other labels.
- **Large selected blocks in dark** — the team builder's battle cards and team chips use a `primary/20` wash with `foreground` text in dark; dark `primary` is a bright periwinkle, and a card-sized block of it looked out of tone.

The `line` variant keeps its underline look (transparent surface, `foreground` text). A screen that
wants tabs of its own overrides them at the call site, as `session-tabs.tsx` does — it never edits
the `default` variant.

### Actions

From `components/shared/action-buttons.tsx`:

- **Create** → a button *with* a label (`CreateButton`), at the start or end of the list.
- **Edit / delete on a row** → icon buttons (`EditAction`, `DeleteAction`) inside `RowActions`,
  always with a tooltip *and* `sr-only` text, so the action is discoverable by mouse and readable by
  a screen reader.
- **Destructive actions get a confirm dialog** — see `delete-member-dialog`, `delete-session-dialog`,
  `delete-match-dialog`.
- **A dangerous menu entry takes `DropdownMenuItem`'s `variant="destructive"`**, never a hand-rolled
  `className`: the variant already carries the red text and the `destructive/10` surface on hover.
  `user-menu` is the worked example — the account name in a `DropdownMenuLabel` at the top, a
  `DropdownMenuSeparator`, then "Đăng xuất" last, which is shadcn's own account-menu pattern.

### Empty state

`components/shared/empty-state.tsx` (`<EmptyState message icon? action? />`) is the **only** way to
say "loaded fine, holds nothing". Same frame, same spacing, same type scale as
`components/shared/error-state.tsx` — two branches of one story should look alike.

One dialect: `flex flex-col items-center gap-3 py-8 text-center`. The dashed-border variant
(`rounded-lg border border-dashed p-4`) is gone. Inside a table it arrives through `table-body-state`;
outside one, call it directly.

The `border-dashed` left in the app is the drag-and-drop drop-zone border (`member-pool`, `slot-cell`,
`prefill-banner`), not an empty state.

### A missing page or a crash → `app/not-found.tsx`, `app/error.tsx`

A record read by id that answers 404 never comes back, so `QueryBoundary` offers `notFoundBack` there
in place of a retry.

Both are the app's own, inside the root layout (header, tab bar and footer stay): the guild seal
at its `lg` size, a one-line heading in `font-heading`, one short sentence, and the way back to the
attendance page. The error boundary adds "Thử lại", which calls `reset()`, and never prints the
thrown message - it is written for developers; the `digest`, when there is one, is shown so an admin
can quote it.

### Unsaved work → a save bar pinned to the bottom

A Guild switch writes the cookie before the page reloads, so the browser's own leave question comes too
late. `useUnsavedWork` lets the header ask first without knowing any feature.

A screen that builds a draft before writing it (the team builder, the attendance grid) keeps its Save and its discard
button in **`components/shared/unsaved-changes-bar.tsx`**, rendered only while there is something to
save: "N thay đổi chưa lưu · Đặt lại · Lưu", the save's error in place of the count. It is
`sticky` at the end of the screen's column, `--app-bottom-inset` plus a small gap from the bottom
(so it clears the phone's tab bar), so the button stays in reach wherever the page is scrolled,
and **never `fixed`**: sticky leaves the last row of content uncovered, and it
creates no containing block for the `position: fixed` elements of the screen (see *Entrance and
data reveal*). The team builder also binds Ctrl+S / Cmd+S to the same save (`useSaveShortcut`),
and Ctrl+Z / Cmd+Z to an undo of the open day's latest edit (`useUndoShortcut`). A phone has no
keyboard, so the bar also takes an optional `undo` (`{ onUndo, canUndo }`) and then shows "Hoàn tác"
between the reset and the save, running the very same undo; the attendance grid passes none. The undo steps live
in `formation-store` per day and are taken in one place, `editActiveDraft`, so a new kind of edit is
undoable by going through it; a note typed in one go is one step. Inside a text field Ctrl+Z stays
the browser's own text undo. Inside a dialog neither shortcut touches the formation behind it
(Ctrl+S still blocks the browser's "save page").

The actions that are not about saving (copy a line-up, announce on Discord) stay in the screen's
toolbar at the top. An action that must not run on unsaved work is disabled while the draft is
dirty and says why in a tooltip, rather than opening a dialog only to refuse.

**The team builder on a phone** (below `md`) shows one team at a time. `TeamSwitcher` - ten chips,
five by two, each with the team's name and how many of its six slots are filled - picks which; the
team shown lives in `team-view-store`, apart from `formation-store`, because looking at a team is not
an edit and must never become an undo step. The other teams are hidden with CSS (`max-md:hidden`),
not left out of the tree: no screen size is read in JS, so nothing mismatches at hydration, and every
slot stays registered with dnd-kit. Cards drag on a mouse after 8px (`MouseSensor`) and on a finger
after a 250ms press (`TouchSensor`), so a swipe scrolls; a card is never `touch-none`. Below `sm` a
slot's note folds behind a button (a jade dot when there is one) and opens on its own row.

On the team builder the formation grid comes in two layouts (`FormationLayout`): `screen` keeps the
formation banner to one line, since the day tab right above it already names the battle; `capture` -
the image posted to Discord, read without the tabs around it - keeps five columns and all ten teams
whatever the window, no chips, and the tall banner as its only headline.

### Feedback after a write → a toast

One `<Toaster position="top-center" />` lives in `components/providers.tsx`; a screen
raises one through **`components/shared/toast.ts`** (`toastSuccess` / `toastError`), never by calling
`sonner` directly. Top centre because on a phone a thumb covers the bottom half of the screen, which
is exactly where the attendance buttons sit. It takes no `theme`: `components/ui/sonner.tsx` reads the
active one from next-themes, so the toast matches the page in both themes.

The two tones are the app's own: emerald for a success, `destructive` for a failure — the "Có" and
"Không" marks again. Sonner takes a surface as three custom properties, so `toast.ts` sets them
together: `--normal-bg` is a 10% tint of the accent over `--background`, `--normal-text` and
`--normal-border` are the accent itself. Soft tint, never a filled accent, so the sentence stays
readable. Tailwind 4 only emits the palette variables the app actually uses, which is why the accent
is `--color-emerald-600` (in use elsewhere) and not `--color-green-600` (not emitted, so it would
silently resolve to nothing).

Every successful write says so in a toast. A dialog closing, a row appearing or a save bar
vanishing is a side effect the eye can miss, and the same screens already toast some writes (leave,
reopen, attendance) while others stayed silent, which reads as "did it save?". `MutationForm` owns
the success toast (`successMessage`) so a dialog cannot forget it and `run` stays a pure write.
The one exception is a write whose result is the screen's own reveal: the cat race draw is the
animation, and a toast naming the winner would spoil it.

Where a *failure* shows is a separate choice:

- **A write with no visible result of its own** → a toast, success and failure both, so the two
  outcomes land in the same place. `member-attendance-card` is the worked example: pressing "Có"
  changes one button's fill, which is too quiet to read as "saved".
- **A write inside a table or a dialog** → the inline error line that keeps its slot (see *Motion*,
  "A mutation error keeps its slot"). The form is still open and the error sits next to the field
  to fix, which a toast that fades would not. The attendance grid writes from its save bar instead,
  and the bar carries the error in place of its count.

No success toast when the write failed, when `recoverSession` took over an expired session, or when
a batch only partly landed: the toast would contradict the error still on screen.

### Motion

Six tokens in `app/globals.css` are the app's whole motion vocabulary:

| Token | Value | Used for |
|---|---|---|
| `--duration-fast` | 120ms | colour changes, hover, press |
| `--duration-base` | 200ms | showing/hiding content inside a frame that already exists |
| `--duration-slow` | 320ms | skeleton ⇄ data |
| `--ease-out-soft` | `cubic-bezier(0.16, 1, 0.3, 1)` | every easing |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | hover lift and press of a control (overshoots slightly, transform only) |
| `--duration-drift` | 9s | a banner scene's single slow drift (Ken Burns) on page open; 320ms cannot read as a camera move |

Tailwind 4 has an `--ease-*` namespace, so `--ease-out-soft` gives the `ease-out-soft` class; it has
**no** `--duration-*` namespace, so a duration is written `duration-[var(--duration-base)]`.

**Motion never changes the geometry of the layout**: no `height`, no `width`, no `scale` on table
content, and no `translate` on anything already in place. A transition that moves something is
exactly what makes the layout jump. An element *arriving* may rise a few pixels as it fades in (see
"Entrance and data reveal" below), because a transform does not reflow its neighbours. The same holds
for the next step of a multi-step dialog (`StepSlide`, `--animate-step-forward` / `--animate-step-back`): it
slides 24px in from the right going forward and from the left going back, over `--duration-base`, and ends on
`transform: none`. Only the arriving step moves; the step it replaces unmounts at once. The wrapper clips
sideways (`-mx-6 overflow-x-clip px-6`, the dialog's own padding) so the slide adds no scrollbar and the
footer still bleeds to the panel edge. Beyond that,
one exception: a popup in a portal (`SelectContent`, `DropdownMenuContent`, `DialogContent`) sits
outside the layout flow, so it may slide in. `SelectContent` rises from below
(`data-open:slide-in-from-bottom-8`) over `--duration-slow`, and needs
`alignItemWithTrigger={false}` — in align-to-item mode the popup covers the trigger and its
animation is switched off. Animating geometry inside a table would need a fixed-width slot around
it - otherwise the table jumps.

One easing exception, and it needs this good a reason: the gold sheen crossing the header's login
button (`components/shared/header-login-button.tsx`) is `ease-linear`. A shine reads as a light
source moving over a surface at a steady speed, and `ease-out-soft` spends three quarters of the
travel in its first 40ms - the band is off the far edge before the eye finds it.

**The cat race stage is the one place that keeps its own motion.** Its overlays (countdown lanterns
and the popping digit, the CHẠY! / NƯỚC RÚT banners, the ĐỔI NGÔI bar, the finish flash, the photo
finish and the result card), plus the race board's row slide and the blinking TRỰC TIẾP dot beside it,
have their own keyframes and durations in `globals.css`, as `--stage-*` variables of the
`[data-slot="cat-race-stage"], [data-slot="cat-race-hud"]` block, and use `scale`. The stage is a staged broadcast for a whole guild
to watch, not an interface responding to input: a 1.5s banner that slides in and out, or a number that
lands at 1.9x and settles, is the content itself, and four 120-320ms tokens cannot express it. The
exception stays inside that block, so nothing else in the app can borrow it by accident; its colours are
a fixed palette for the same reason (see "Themes" above), and reduced motion is still answered by the
global rule below.

`prefers-reduced-motion: reduce` is answered **once**, at the end of `globals.css`, for the whole app —
never repeated at a call site.

**Spinner or skeleton?**

| Situation | Use |
|---|---|
| Row count still unknown — the first load | **Skeleton** shaped like the table |
| The frame is there, waiting on something the user just did | **Spinner** in that button or cell |
| Background refetch, the old data is still correct | **Nothing** — keep the old data |

The app's only spinner is `components/shared/spinner.tsx`: `size` is `"sm"` (`size-3.5`) or `"md"`
(`size-4`). Pass `label` only where the spinner sits somewhere that has no name of its own; a button
with visible text, or `RowActionButton` (which adds its own `sr-only`), leaves it out — a second label
there only duplicates the accessible name.

**A mutation error keeps its slot.** An error line rendered above or below a table lives inside a
wrapper with a fixed minimum height (`min-h-*`), so the error appearing does not push the table or the
pagination bar down - see `members-panel`.

### Entrance and data reveal

Data arrives, it does not snap in. Four pieces, all CSS, in `app/globals.css` and `lib/motion.ts`;
`--animate-reveal` and `--animate-shimmer` join the four motion tokens above.

| What | How | Moves |
|---|---|---|
| A new page | every direct child of `<main>` runs `page-enter`, staggered 60ms by `nth-child` | fade + 6px rise |
| Rows of any table | `[data-slot="table-body"] > tr` runs `fade-in-soft`, staggered 25ms up to the tenth row | opacity only (see *Tables*) |
| Tiles and cards of loaded data | `REVEAL_CLASS` + `revealStyle(index)` from `lib/motion.ts`, 40ms steps, capped at the ninth item | fade + 4px rise |
| A block far below the fold | `ScrollReveal` (`components/shared/scroll-reveal.tsx`) wraps it and flips `data-revealed` when it is scrolled to, which plays `page-enter` | fade + 6px rise |
| Waiting | `Skeleton` sweeps a highlight across (`animate-shimmer`) instead of pulsing | background only |

- **Every entrance fills `backwards`, never `both`, and every keyframe ends on `transform: none`.**
  A transform left on an element after it lands makes it the containing block of each
  `position: fixed` descendant: the team builder's `DragOverlay` and the Discord capture sheet would
  then be placed against the page block instead of the viewport.
- **A page taller than a couple of screens reveals as it is scrolled, the rest arrives with the
  page.** The landing page is the worked example: the hero keeps the staggered `page-enter` of
  `<main>`, and each block under it waits for the fold inside a `ScrollReveal`, which replaces that
  stagger rather than adding to it. Blocks that all arrive at load are blocks nobody below the fold
  ever sees arrive. Only the wrapper is a Client Component - the blocks themselves stay on the
  server - and its observer window is open far above the screen, so a block a wheel flick carries
  past in one frame is still revealed (the observer reports a change of state, not a position).
- **The formation grid never reveals.** It is screenshotted for the Discord announcement and dragged
  over; a column caught mid-fade would be sent half transparent. The team builder gets the page
  entrance and nothing else.
- Used today by `member-attendance-card`, `attendance-summary-dashboard` and
  `session-list`. A new list of loaded data takes the same helper, never a delay of its own. A
  component without a `className` prop is wrapped (the dashboard wraps each card in a one-cell
  `grid`, so it still stretches to the row).
- The reduced-motion rule in `globals.css` also zeroes `animation-delay`; otherwise a staggered list
  would still hold its items back after the animation itself is gone.

### Tables

- Loading / Failure / Empty / Data → **`table-body-state`**, placed inside `<TableBody>`. It owns all
  four branches and their order (failure before loading — the same convention as `query-boundary`),
  derives `colSpan` **once** from the `columns` prop, and crosses between branches with opacity. The
  call site only says what a row *looks like*, through `renderRow`, never which branch wins.
- `columns` must equal the header's `<th>` count. A table whose column count follows the data must
  pin that count in **one** variable shared by header and body — see `attendance-grid`.
- A column only some viewers get (an action column behind a role) disappears from the **header, the
  row and `columns` together**, on one flag passed to both. Rendering a disabled or empty cell
  instead keeps a column that says nothing; leaving `columns` behind breaks every `colSpan` in
  `table-body-state`. (The attendance grid no longer has one: an admin presses the cells.)
- A row that summarises the columns (the attendance grid's "Cả bang" totals) is a second header row
  of `td` cells: it stays in view above the rows, and it adds no `th` to the column count.
- The table's look lives in `TABLE_SKIN` inside `DataTableFrame` (`components/shared/data-table-frame.tsx`), never in
  `components/ui/table.tsx`, which a shadcn update would overwrite: header rows on `secondary` (a
  navy tint) under a 2px navy rule, body rows striped `card` / a light `card`-`muted` mix (opaque, so
  a pinned column can inherit it), a neutral hover.
- Paging → `use-table-pagination` (client-side, resets to page 1 when the filter changes) rendered
  with `table-pagination-bar` / `page-size-select`. The pagination bar **always** renders, even at one
  page, so filtering does not move the layout. Below `lg` the page numbers hide and only the four
  arrows stay: eleven cells of `size-10` are wider than a phone, and a strip that overflows the page
  widens the whole layout viewport - the phone then zooms out, and the fixed tab bar lands below the
  fold. `lg` and not `sm`, because a phone turned sideways is 640-1000px wide and the numbers
  overflowed it too. The "trang x/y" count beside it still says where you are.

### A shortcut → a key cap (`Kbd`), on the button itself

A button that also answers to the keyboard wears its keys as `Kbd` caps from `components/ui/kbd.tsx`
(shadcn), beside the label rather than only in a tooltip nobody hovers. The tactic editor's toolbar
is the worked example.

- **One source for the keys.** `features/tactics/lib/shortcuts.ts` holds both the key map the
  keyboard handler reads and the caps the toolbar draws, so a rebound key can never disagree with
  the cap that advertises it. `shortcutLabel` writes the same shortcut out as one line for `title`.
- **The caps are `aria-hidden`.** The button's `title` already carries the whole shortcut; a screen
  reader reading "⇧ Z" on top of it only repeats it.
- **A tablist steps with the arrow keys.** Left goes back one tab, right goes on one, stopping at
  both ends rather than wrapping — the tactic editor's stage strip and the read-only viewer share
  `useStageArrows`, and both show the two caps through `StageArrowHint`. The keys are off while the
  focus sits in a field (`isTypingTarget`), so renaming a stage still moves the caret.
- **The walk is the ARIA tablist pattern, not only a shortcut.** The keys answer from anywhere on the
  page, because a hand on the map is where an admin walks the stages from; but each tab takes a
  roving `tabIndex` (`0` on the selected one, `-1` on the rest) so Tab reaches the strip once, and a
  walk that started on a tab carries the focus to the newly selected one. `useStageArrows` returns
  the ref for that — put it on the element holding `role="tablist"`.
- **The modifier is the machine's**: `useModifierKey` says "⌘" on a Mac and "Ctrl" elsewhere. It
  reads the platform through `useSyncExternalStore`, whose server snapshot is "Ctrl" — reading
  `navigator` during render would be a hydration error rather than a wrong label.

---

## 7. Naming conventions

The table lives in [`apps/web/CLAUDE.md`](../CLAUDE.md), which loads for every file in the app. Route
paths are Vietnamese because they are user-visible; see
[`routing.md`](../../../.claude/rules/web/routing.md).

---

## 8. Tests

Rules: [`tests.md`](../../../.claude/rules/web/tests.md).

Vitest, `pnpm test`. Tests live in `__tests__/` beside the folder they cover and run in the **node**
environment by default. Most files here are `.test.ts` on node. Anything needing a DOM — a hook
test, and the component tests — opts in with `// @vitest-environment jsdom` on its first line, so
the rest of the suite stays on node; the include glob is `**/__tests__/**/*.test.ts?(x)`, so a
`.tsx` test is picked up too. Component tests are the exception, not the rule: the two that exist
cover `components/shared/mutation-dialog.tsx`, because the five write rules it holds have no pure
function to test them through, and `components/shared/session-label.tsx`, because a convention about
which icon and which colour appear can only be checked by rendering it.
`@testing-library/react` has no `jest-dom` beside it — assert with
Vitest's own matchers. `vitest.config.ts` pins `TZ=Asia/Ho_Chi_Minh`, because half the logic under
test is about Vietnamese-time boundaries and it must not depend on the machine running it, and sets
`clearMocks: true` so `mock.calls` starts empty in every `it()`. Without it a
`toHaveBeenCalledTimes` silently counts the previous test's calls as well, which is exactly how a
duplicate-request assertion can pass while the duplicate is still there. Only the recorded calls are
cleared, so an implementation set in a `beforeEach` survives — never write a test that relies on
call counts carrying over from an earlier one.

What is worth testing here is the pure `lib/` layer — `assignment`, `formation-diff`, `prefill`,
`pool`, `session-status`, `date-parts`, `session-subtitle` — plus `lib/api-client.ts`. Extracting
a derivation into `lib/` so it can be tested without rendering is the intended move.

The session path is covered too, and deliberately: `features/auth/core/__tests__/jwt.test.ts` pins
`verifyJwt` — a hand-written HS256 verifier — including the algorithm-confusion case (`alg: "none"`
with a signature forged to match still returns `null`), and `__tests__/proxy.test.ts` builds a real
`NextRequest` for the four branches that matter: valid access token, renewal (new cookies land on
**both** request and response), a dead session redirected off an admin route with its stale cookies
cleared, and a missing `AUTH_SECRET`, where the proxy must redirect to the login page instead of
throwing — throwing would take down every page at once. Tokens are signed with
`core/__tests__/sign-token.ts` (Web Crypto, no new dependency).

Above that layer sit the hooks that wire it together, where the real bugs live: the five hooks of
`features/team-builder` are covered in `features/team-builder/hooks/__tests__/`, rendered with
`@testing-library/react` through the shared `renderFormationHook` helper (fresh QueryClient, both
Zustand stores reset).

---

## 9. Anti-patterns

Every old row now lives as a rule: `fetch` in a component, API data in a store, two hooks on one
slice, listing another feature's keys, an internal import from another feature, `"use client"`
everywhere → [`data-flow.md`](../../../.claude/rules/web/data-flow.md) and
[`components.md`](../../../.claude/rules/web/components.md); logic in a page, a hard-coded path, an
unguarded admin route → [`routing.md`](../../../.claude/rules/web/routing.md); editing
`components/ui/` for one variant → [`components.md`](../../../.claude/rules/web/components.md);
re-wording the backend's error, recomputing a deadline →
[`data-flow.md`](../../../.claude/rules/web/data-flow.md).

---

## 10. Summary

Three questions to check the structure with:

1. Adding a screen → one thin page in `app/`, everything else inside one `features/` folder?
2. Deleting a feature → does one folder plus one route go away cleanly?
3. Looking at `features/` → can you tell what the app does?
