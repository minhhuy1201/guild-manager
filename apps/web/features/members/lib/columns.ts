/**
 * The Discord column is dropped below `sm`: on a phone the name, class, role and actions are what a
 * row is for, and the account name is secondary.
 */
export const DISCORD_COLUMN = "max-sm:hidden";

/**
 * The actions column stays pinned to the right edge, so edit and delete are reachable even when
 * the table still scrolls sideways. `bg-inherit` takes the row's opaque stripe colour.
 */
export const ACTIONS_COLUMN = "sticky right-0 bg-inherit";

/** Per-column classes in header order, so the skeleton hides the same column as the header. */
export const MEMBER_COLUMN_CLASSES = [
  undefined,
  undefined,
  DISCORD_COLUMN,
  undefined,
  undefined,
] as const;
