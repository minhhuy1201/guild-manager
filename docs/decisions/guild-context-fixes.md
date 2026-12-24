# Decision log - guild-context-fixes

Bugs found on 2026-12-24 where a link, tab, form or button acts on another Guild than the one the user sees. Tickets: `docs/plans/guild-context-fixes/`.

## 2026-12-24 - A Discord link switches the Admin's Guild without asking

- **Decided by:** user (chủ app)
- **Decision:** when an Admin opens a "Xem POV" or "Mở website" link of the Guild they are not on, the web switches to that Guild by itself. Other open tabs are covered by the stale-tab dialog (ticket 03).
- **Reason:** the Admin clicked the link to get there; a question adds a step.
- **Changes:** adds a second way to change the active Guild besides the header picker (`docs/specs/federation.md`).

## 2026-12-24 - An Admin cannot submit a POV in a Guild they do not belong to

- **Decided by:** user (chủ app)
- **Decision:** submitting a POV answers 403 when the submitter's Character is not in the active Guild. Viewing, hiding and showing POVs there stay allowed.
- **Reason:** the spec requires a Character and the battle day it writes to to share a Guild.
- **Changes:** nothing in the spec; the shipped code did not follow it.

## 2026-12-24 - A role changed together with a Guild move applies in the destination

- **Decided by:** user (chủ app)
- **Decision:** when an Admin changes a member's Guild and role in one save, the new role and Grants hold in the destination Guild, and the Guild Leader cap counts there. A move with an unchanged role still resets it to Member.
- **Reason:** the save reported success while dropping the appointment.
- **Changes:** narrows the "Chuyển bang" rule in `docs/specs/federation.md` that a move resets the role.

## 2026-12-24 - Past days after a Guild move are left as they are

- **Decided by:** user (chủ app)
- **Decision:** leave and Auto-attend answers are computed from the member's current Guild, so a move changes past days of both Guilds. This plan does not fix it.
- **Reason:** a fix needs a stored move date, hence a migration; it is separate work.
- **Changes:** none.

## 2026-12-24 - A Manager who changes Guild becomes a Member

- **Decided by:** user (chủ app)
- **Decision:** a move with an unchanged role turns a Manager into a Member, as it does a Guild Leader. It applies to every move, the sign-in ones included. An Admin stays Admin.
- **Reason:** not recorded
- **Changes:** overrides "MANAGER mất Grants" in the "Chuyển bang" rule of `docs/specs/federation.md`, under which a Manager kept the role.
