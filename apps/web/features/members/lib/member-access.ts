import { GuildRole } from "@guild/shared/enums";
import type { GuildMember } from "@guild/shared/schemas";

/** What the viewer may do to one member row. */
export interface MemberAccess {
  /** Whether the row opens the edit form */
  canEdit: boolean;
  /** Whether the row offers deletion */
  canDelete: boolean;
  /** Why the row shows a lock instead of its buttons; read only when `canEdit` is false */
  viewOnlyReason: string;
}

/** Lock reason for a Guild Leader looking at an Admin's or another Guild Leader's row. */
const ADMIN_MANAGED_ROW = "Chỉ ADMIN sửa được hàng của Đương Gia và ADMIN";

/** Lock reason for a Manager looking at a row that is not a plain Member's. */
const MEMBER_ROWS_ONLY =
  "Quản lý chỉ sửa được hàng của bang chúng, không sửa hàng của Quản lý, Đương Gia hay ADMIN";

/** Lock reason for a viewer who writes nothing. */
const READ_ONLY = "Bạn chỉ xem được danh sách thành viên";

/** Roles whose rows only an Admin writes. */
const ADMIN_MANAGED_ROLES: readonly GuildRole[] = [
  GuildRole.ADMIN,
  GuildRole.GUILD_LEADER,
];

/**
 * What a viewer may do to a member's row.
 *
 * Courtesy only: the rules live in `CharactersService` and the controller, so
 * a request sent straight to the API never passes through here. This keeps buttons that would only
 * answer 403 out of sight.
 * @param viewerRole - Role of the signed-in viewer, undefined while the session loads
 * @param member - The member of the row
 * @returns An Admin does anything; a Guild Leader edits and deletes every row but an Admin's or a
 * Guild Leader's; a Manager edits Member rows only and deletes nobody; anyone else, or an unknown
 * viewer, only reads
 */
export function memberAccess(
  viewerRole: GuildRole | undefined,
  member: GuildMember
): MemberAccess {
  switch (viewerRole) {
    case GuildRole.ADMIN:
      return { canEdit: true, canDelete: true, viewOnlyReason: READ_ONLY };
    case GuildRole.GUILD_LEADER: {
      const isOpen = !ADMIN_MANAGED_ROLES.includes(member.role);

      return {
        canEdit: isOpen,
        canDelete: isOpen,
        viewOnlyReason: ADMIN_MANAGED_ROW,
      };
    }
    case GuildRole.MANAGER:
      return {
        canEdit: member.role === GuildRole.MEMBER,
        canDelete: false,
        viewOnlyReason: MEMBER_ROWS_ONLY,
      };
    default:
      return { canEdit: false, canDelete: false, viewOnlyReason: READ_ONLY };
  }
}
