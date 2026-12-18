# Decision log - ui-audit

Spec: `docs/specs/2026-12-17-ui-audit.md`

## 2026-12-17 - Team builder is desktop-only, no phone flow

- **Decided by:** user
- **Decision:** `/xep-team` is designed for desktop only. No phone layout or tap-to-assign flow is drawn or built.
- **Reason:** the page is `desktopOnly: true` (`apps/web/components/shared/nav-items.ts:60`) and is left out of the phone tab bar.
- **Changes:** spec WP2.1 sentence about holding 250ms on a phone (corrected in the draft before approval).

## 2026-12-17 - Approve WP1, WP3, WP4; narrow WP2 to 2.3 and 2.7

- **Decided by:** user
- **Decision:** WP1, WP3 and WP4 are approved in full. From WP2 only 2.3 (one control row, drop the duplicate banner) and 2.7 (send hint under the button, larger unsaved dot) are done. WP2.1, 2.2, 2.4, 2.5 and 2.6 are dropped. WP5 and WP6 are not decided yet.
- **Reason:** not recorded
- **Changes:** spec WP2 rows 2.1, 2.2, 2.4, 2.5, 2.6 and open question 1 (WP2.1 as a separate feature spec) no longer apply. WP1.1 replaces the literal emerald/amber attendance colours with tokens, so the matching line in `.claude/rules/web/display.md` ("A literal colour is only for ... attendance state colours") changes with it.
