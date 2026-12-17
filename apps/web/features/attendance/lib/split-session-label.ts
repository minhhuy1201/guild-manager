const SEPARATOR = " · ";

/** A battle label cut into the day and time, and the kind of battle. */
export interface SplitSessionLabel {
  /** "Thứ 7 · 20:00" */
  when: string;
  /** "Bang Chiến", "" when the label has no kind part */
  kind: string;
}

/**
 * Cut a battle label ("Thứ 7 · 20:00 · Bang Chiến") at its last separator, so a narrow column can
 * set the day and time on one line and the kind of battle on the next instead of cutting the end.
 * A label with a single part has no kind.
 * @param label - The label as the API sends it
 * @returns The day and time, and the kind of battle
 */
export function splitSessionLabel(label: string): SplitSessionLabel {
  const cut = label.lastIndexOf(SEPARATOR);
  if (cut === -1 || label.indexOf(SEPARATOR) === cut) {
    return { when: label, kind: "" };
  }
  return {
    when: label.slice(0, cut),
    kind: label.slice(cut + SEPARATOR.length),
  };
}
