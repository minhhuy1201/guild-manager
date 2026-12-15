/** Why a POV is no longer the submitter's visible POV for its match. */
export enum PovRemovalReason {
  /** The submitter sent a new link for the same match. */
  REPLACED = "REPLACED",
  /** The submitter deleted it. */
  DELETED = "DELETED",
}
