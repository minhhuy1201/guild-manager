# Decision log: scrim-guests

## 2026-12-21 - Prefill waits for the Guest list

- **Decided by:** implementer agent for ticket 03, accepted by the main session (autonomous run)
- **Decision:** The team builder withholds the prefill proposal until the Guest list has loaded, except on a Guild War day. A failed Guest query counts as an empty list, so prefill still runs.
- **Reason:** A prefill seeded before the Guests arrive would drop Guest slots for good.
- **Changes:** Fills a gap in ticket 03; spec and plan are otherwise unchanged.
