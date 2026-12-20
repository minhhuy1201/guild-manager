/** Layout shared by every slot of the phone's tab bar, so a button slot reads like its link siblings. */
export const TAB_SLOT_CLASS =
  "relative flex h-full w-full flex-col items-center justify-center gap-1 text-xs font-medium outline-none transition-colors duration-[var(--duration-fast)] focus-visible:bg-foreground/5 before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:rounded-full before:bg-jade before:opacity-0 before:shadow-[0_0_10px_var(--jade)]";

/** The slot's look when its page is open: full-strength text, a jade icon and bar, a faint wash. */
export const TAB_SLOT_ACTIVE_CLASS =
  "bg-jade/10 text-foreground before:opacity-100 [&_svg]:text-jade";

/** The slot's look otherwise. */
export const TAB_SLOT_IDLE_CLASS = "text-muted-foreground";
