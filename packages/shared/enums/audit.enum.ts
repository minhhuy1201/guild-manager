/** Where an audit entry came from. Must match Prisma's `AuditSource`. */
export enum AuditSource {
  /** An API request from the web app */
  WEB = "WEB",
  /** A slash command or a button in Discord */
  DISCORD = "DISCORD",
  /** A Guild move made automatically when a member signed in */
  SIGN_IN = "SIGN_IN",
}

/** How the audited action ended. Must match Prisma's `AuditResult`. */
export enum AuditResult {
  /** The write went through */
  SUCCESS = "SUCCESS",
  /** A signed-in person was refused for lack of permission */
  DENIED = "DENIED",
}

/** Vietnamese display label per source. */
export const AUDIT_SOURCE_LABEL: Record<AuditSource, string> = {
  [AuditSource.WEB]: "Web",
  [AuditSource.DISCORD]: "Discord",
  [AuditSource.SIGN_IN]: "Đăng nhập",
};

/** Vietnamese display label per result. */
export const AUDIT_RESULT_LABEL: Record<AuditResult, string> = {
  [AuditResult.SUCCESS]: "Thành công",
  [AuditResult.DENIED]: "Bị từ chối",
};
