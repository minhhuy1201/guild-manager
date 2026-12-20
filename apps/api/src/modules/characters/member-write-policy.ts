import { GuildRole } from '@guild/shared/enums';
import { assertNever } from '@guild/shared/lib';

/** How many Guild Leaders one Guild may have at once. */
export const MAX_GUILD_LEADERS = 5;

/** Message when a Guild Leader writes the row of an Admin or a Guild Leader. */
const HIGH_ROWS =
  'Đương Gia không được sửa hay xoá hàng của ADMIN hay Đương Gia.';

/** Message when a Guild Leader tries to make someone an Admin or a Guild Leader. */
const APPOINT_ADMIN_ONLY =
  'Chỉ ADMIN được phong hoặc bãi nhiệm Đương Gia và ADMIN.';

/** Message when someone below a Guild Leader sends a role or a Grant. */
const ROLE_FIELDS =
  'Chỉ ADMIN và Đương Gia được đổi vai và quyền của thành viên.';

/** Message when a Manager writes a row that is not a plain Member's. */
const MEMBER_ROWS_ONLY =
  'Bạn chỉ được sửa thành viên thường, không sửa hàng của Quản lý, Đương Gia hay ADMIN.';

/** Message for a Member, whom the route guard already stops; kept so the rule stands on its own. */
const NO_RIGHT = 'Bạn không có quyền thực hiện thao tác này.';

/**
 * Roles only an Admin hands out, takes away, or writes the row of. A Guild Leader below them may
 * write everyone else in their Guild.
 */
const ADMIN_MANAGED_ROLES: readonly GuildRole[] = [
  GuildRole.ADMIN,
  GuildRole.GUILD_LEADER,
];

/**
 * Whether a caller may write one member row: create, edit or delete it, and set its role.
 *
 * The rank rule only. The Guild bound comes from the active Guild (a row of another Guild reads as
 * missing), the five-leader cap and the last-Admin guard need the database, and the Grants follow
 * the role the row ends up with; the member service runs all of them.
 * @param actorRole - The role of who writes
 * @param target - The row written as it is now, null when creating
 * @param nextRole - The role sent, undefined when the write sends none
 * @returns The Vietnamese refusal, or null when allowed
 */
export function memberWriteDenial(
  actorRole: GuildRole,
  target: { role: GuildRole } | null,
  nextRole: GuildRole | undefined,
): string | null {
  switch (actorRole) {
    case GuildRole.ADMIN:
      return null;
    case GuildRole.GUILD_LEADER:
      if (target && ADMIN_MANAGED_ROLES.includes(target.role)) {
        return HIGH_ROWS;
      }
      if (nextRole && ADMIN_MANAGED_ROLES.includes(nextRole)) {
        return APPOINT_ADMIN_ONLY;
      }
      return null;
    case GuildRole.MANAGER:
      if (nextRole !== undefined) return ROLE_FIELDS;
      if (target && target.role !== GuildRole.MEMBER) return MEMBER_ROWS_ONLY;
      return null;
    case GuildRole.MEMBER:
      return NO_RIGHT;
    default:
      return assertNever(actorRole);
  }
}
