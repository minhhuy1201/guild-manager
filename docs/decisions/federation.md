# Decisions: Liên đoàn Mèo Mập

Spec: [`docs/specs/federation.md`](../specs/federation.md) (approved 2026-12-20).

## 2026-12-20 - Guild isolation tested against a real Postgres

- **Decided by:** user (chủ app)
- **Decision:** Add an integration test suite that runs against a real PostgreSQL (service container
  in CI, the local Docker database in development). It seeds two Guilds and calls every endpoint that
  takes an id with an actor of one Guild and an id of the other, expecting 404. It ships as its own
  ticket and adds one CI job.
- **Reason:** with the mocked Prisma used by every existing API test, a test can only check the
  condition a service sends, not that the real query filters by Guild; cross-Guild leakage is the
  feature's largest risk.
- **Changes:** settles the open "Cần quyết" item under Testing Decisions in the spec.

## 2026-12-20 - Non-Admin without a home Guild is rejected

- **Decided by:** user (chủ app)
- **Decision:** An actor who is not an Admin and has no home Guild gets 403 on every route behind `JwtAuthGuard`. No fallback to `giang-ho`.
- **Reason:** a fallback would show Giang Hồ data to a former member of another Guild.
- **Changes:** fills a case the sketch's `resolveActiveGuild` signature did not cover.

## 2026-12-20 - Admin Guild field in the members tab belongs to ticket 14

- **Decided by:** user (chủ app)
- **Decision:** The web control for an Admin to change a member's Guild ships in ticket 14. Ticket 01 covers the API only.
- **Reason:** ticket 01 lists no web work; ticket 14 owns Guild selection UI.
- **Changes:** narrows the web part of the ticket 01 criterion "ô bang chỉ ADMIN sửa được".

## 2026-12-20 - Bot token lists the server's roles and channels

- **Decided by:** implementer observation, no user decision
- **Decision:** The "Bang hội" tab fills its dropdowns from `GET /guilds/{guild.id}/roles` and
  `GET /guilds/{guild.id}/channels` (Discord API v10), called with the bot token. No hand-typed id
  field is needed. A read-only probe with the local test application on 2026-12-20 returned `200` for
  both: 41 roles (17 of them `managed`) and 61 channels across types 0, 2, 4, 5, 15 and 20. Channel
  dropdowns offer text (0) and announcement (5) channels only, as those are the ones the bot posts to.
- **Reason:** the sketch's open question asked whether the bot token can read the channel list. Docs:
  Get Guild Roles "Returns a list of role objects for the guild."; Get Guild Channels "Returns a list
  of guild channel objects. Does not include threads." and "This endpoint omits any channel your bot
  doesn't have permission to view." (https://docs.discord.com/developers/resources/guild). Roles with
  `managed: true` ("whether this role is managed by an integration",
  https://docs.discord.com/developers/topics/permissions) and `@everyone` (same id as the server) are
  left out of the role dropdown, as no one can hold them as a Guild or class role.
- **Changes:** closes the open question in `docs/plans/federation/architecture.md` "Open questions and
  risks"; a channel hidden from the bot never shows in the dropdown, so the tab says so.

## 2026-12-20 - Landing copy follows the founding announcement

- **Decided by:** user (chủ app)
- **Decision:** The `/trang-chu` copy is derived from the federation's founding announcement: tagline "Hai bang hội, một mái nhà", Giang Hồ is the elder and Lon Ton the younger guild, common direction Hard PvP, Quần Chiến, Bang Chiến, goals around Bảng A (compete for rank, hold the position), activities Bang Chiến, Hard PvP, Scrim / Tập Kích and force building.
- **Reason:** the owner supplied the announcement as the source of tone and facts.
- **Changes:** replaces the first draft copy of ticket 15; restores the "Bảng A" goal the first draft had dropped.

## 2026-12-20 - A Guild Leader cannot edit their own row

- **Decided by:** user (chủ app)
- **Decision:** A GUILD_LEADER can write MEMBER and MANAGER rows of their own Guild only. Every ADMIN or GUILD_LEADER row is refused to a leader, their own row included; only an ADMIN edits a leader's row.
- **Reason:** the write policy has no caller identity, and a Manager already cannot edit their own row; keeping one rule is simpler than an own-row exception.
- **Changes:** narrows the spec line "không sửa dòng của ADMIN hay GUILD_LEADER khác" (Bảng quyền): "khác" no longer implies the leader's own row is allowed.

## 2026-12-20 - No DENIED entry for a token without a home Guild

- **Decided by:** user (chủ app)
- **Decision:** The 403 that `JwtAuthGuard` raises for a non-Admin with no home Guild (a member deleted while their token is still valid) writes no audit entry.
- **Reason:** the person has no membership left, so it is not a refusal for missing rights; logging it would add one entry per request the browser makes.
- **Changes:** clarifies the spec's "mọi lần bị từ chối vì thiếu quyền" audit rule.

## 2026-12-20 - Follow-up tickets 16-19

- **Decided by:** user (chủ app)
- **Decision:** Four follow-up tickets: 16 Admin exception on the Team notice retry button; 17 the team builder's manual announcement uses the active Guild's role and Báo bận channel, and the two `NEXT_PUBLIC_DISCORD_*` variables are removed; 18 the web stops guessing "last ADMIN" for other people's rows and shows the API's `LAST_ADMIN` refusal, keeping the self-demotion lock; 19 a Guild move (at sign-in and by an Admin on the web) is visible in the audit log of both the source and the destination Guild.
- **Reason:** traced after tickets 01-15; each is a gap between the spec's intent and the shipped behaviour.
- **Changes:** adds tickets 16-19 to the plan; ticket 17 overrides the ticket 08 hand-back that kept the two web variables.

## 2026-12-20 - Ticket 16-19 hand-back differences accepted

- **Decided by:** user (chủ app), by "tiếp tục" after the hand-back summary
- **Decision:** (a) Ticket 16: a failed Team notice retry writes no audit entry, because `AuditResult` has only `SUCCESS` and `DENIED`; no `FAILED` value or migration is added. (b) Ticket 19: for an Admin move on the web, the source-guild and destination-guild lines may differ by a few milliseconds; they stay recognisable as one event through the shared `{fromGuildId, toGuildId}` payload and before/after. (c) Ticket 18: the `LAST_ADMIN` message shows inline in the dialog through the existing mutation error path, not as a toast. (d) Ticket 16: if the member's character row is gone, the Admin path falls back to the Admin's home guild, as the attendance button does.
- **Reason:** each is the smallest change that keeps the existing protocol; a new enum value would need a shared enum change and a Prisma migration for little gain.
- **Changes:** ticket 16 criterion "gửi thất bại ghi đúng kết quả thất bại"; ticket 19 criterion on one recognisable event; ticket 18 wording "toast".

## 2026-12-20 - Guild switch writes its cookie through a Route Handler

- **Decided by:** user (chủ app), approving the fix for the "This page couldn't load" flash
- **Decision:** the header's Guild picker posts `{ guildId }` to the web app's own `POST /chon-bang` Route Handler, which runs the same Admin-list check and writes the `active_guild` cookie, answering 204 or `{ message }`. The `setActiveGuild` Server Action is gone; the check is a server-only function. The picker still reloads the page after a success.
- **Reason:** a Server Action that writes a cookie makes Next stream a re-render of the open page back in its response. The reload started before that stream ended, and in production the cut-off stream (`TypeError: Error in input stream`) showed Next's global error screen until the reload landed.
- **Changes:** `docs/plans/federation/architecture.md` line "setActiveGuild (server action)"; `features/guilds/api/switch-guild.ts` is exempt from the fetch lint rule because it calls the app's own route, not the backend.

## 2026-12-20 - Header shows Điểm danh, Xếp team, Thiết lập; the rest sits in "Quản lý"

- **Decided by:** user (chủ app)
- **Decision:** the header nav links are Điểm danh, Xếp team and Thiết lập, in that order, each shown only to a viewer who may open it. Every other page the viewer may open (Chiến thuật, POV, Đua mèo, Nhật ký) sits in the "Quản lý" menu, in that order. Chiến thuật and POV are open to everyone, so every viewer now has the menu. The phone's tab bar is unchanged.
- **Reason:** not recorded
- **Changes:** `docs/specs/federation.md` Web section (line 411: "Điểm danh · Chiến thuật · POV · Quản lý ▾", "Quản lý gồm Xếp team, Đua mèo, Thiết lập, Nhật ký ... ẩn hẳn khi không có mục nào") and user stories 58 and 59; `docs/plans/federation/12-header-gon.md` line 5 (three links Điểm danh, Chiến thuật, POV) and line 14 (menu hidden when empty).

## 2026-12-20 - Forum and media channels in the channel picker (ticket 20)

- **Decided by:** user (chủ app)
- **Decision:** (a) Only the three mention-only purposes (Khám acc, Nghịch Thuỷ Hàn, Báo bận) list forum (type 15) and media (type 16) channels; the four purposes where the bot posts keep the old text and announcement filter. (b) Media channels follow the same rule as forum channels. (c) The API adds no channel-type check on save. (d) Code first: the four Discord verifications in ticket 20 are NOT yet done (channels endpoint returns types 15 and 16, `<#id>` links to the forum, `/cau-hinh-kenh` behaviour in a forum and its posts, forums and media refuse plain bot messages). The channel type numbers and these behaviours are unverified knowledge of the Discord API.
- **Reason:** the three purposes only mention the channel; posting into a forum would fail at runtime where nobody watches. A second check on save is one more place to keep in step with the type list.
- **Changes:** ticket 20 "Quyết định cần chủ app chốt"; defers its "Việc cần kiểm chứng trước khi code" until after the code.

## 2026-12-24 - Drop the `bang` option and `/cau-hinh-kenh`

- **Decided by:** user (chủ app)
- **Decision:** No Discord command takes a `bang` option. A command runs in the caller's Guild; for an Admin, `/diem-danh-ho` and `/chao-mung` follow the Guild of the person named. `/cau-hinh-kenh` is removed, and channels are picked only in the "Bang hội" settings tab. An Admin can no longer run `/thong-bao` or `/nhac-diem-danh` for the other Guild. Details: `docs/specs/discord-command-options.md`.
- **Reason:** Everyone saw `bang` although only an Admin's choice counted, and `/cau-hinh-kenh` repeated what the web already does. Both confused users.
- **Changes:** `docs/specs/federation.md` user story 44 and the "Discord bot" lines about `bang` and `/cau-hinh-kenh`; `docs/plans/federation/09-bot-discord-theo-bang.md`, the `bang` criterion.
