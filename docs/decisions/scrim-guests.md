# Decision log: scrim-guests

## 2026-12-21 - Prefill waits for the Guest list

- **Decided by:** implementer agent for ticket 03, accepted by the main session (autonomous run)
- **Decision:** The team builder withholds the prefill proposal until the Guest list has loaded, except on a Guild War day. A failed Guest query counts as an empty list, so prefill still runs.
- **Reason:** A prefill seeded before the Guests arrive would drop Guest slots for good.
- **Changes:** Fills a gap in ticket 03; spec and plan are otherwise unchanged.

## 2026-12-21 - Two cards per Guest in the pool, neutral pool heading

- **Decided by:** main session, autonomous run (review round 1 question R1-#4); the user has not reviewed it yet
- **Decision:** Keep two cards per unplaced Guest: a draggable card in the pool list and a click-to-edit card in the "Khách" section. The pool heading is "Chưa xếp" (was "Thành viên chưa xếp") because the list now holds Guests too.
- **Reason:** Ticket 01 built the section before ticket 03 added dragging. Merging both into one card is a larger UI change than a review nit. Recorded so the user can pick one-card instead.
- **Changes:** Spec line "Bấm thẻ Khách để sửa ... Kéo thả vào ô như Member" is met by two cards, not one.
