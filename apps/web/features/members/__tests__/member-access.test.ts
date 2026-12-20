import { describe, expect, it } from "vitest";
import { GuildClass, GuildRole } from "@guild/shared/enums";
import type { GuildMember } from "@guild/shared/schemas";

import { memberAccess } from "../lib/member-access";

/**
 * A member in the given role; the other fields never matter here.
 * @param role - Role the member holds
 * @returns The member
 */
function memberWith(role: GuildRole): GuildMember {
  return {
    id: "m1",
    name: "Mèo Mập",
    guildClass: GuildClass.THIET_Y,
    guildId: "giang-ho",
    role,
    discordId: null,
    discordUsername: null,
    lastLoginAt: null,
    capabilities: [],
    grantedCommands: [],
  };
}

/**
 * The buttons a viewer gets on a row, without the lock reason.
 * @param viewer - Role of the viewer
 * @param role - Role of the row
 * @returns Whether the row can be edited and deleted
 */
function buttonsOf(viewer: GuildRole | undefined, role: GuildRole) {
  const { canEdit, canDelete } = memberAccess(viewer, memberWith(role));

  return { canEdit, canDelete };
}

describe("memberAccess", () => {
  it.each(Object.values(GuildRole))("Admin sửa và xoá được hàng %s", (role) => {
    expect(buttonsOf(GuildRole.ADMIN, role)).toEqual({
      canEdit: true,
      canDelete: true,
    });
  });

  it.each([GuildRole.MEMBER, GuildRole.MANAGER])(
    "Đương Gia sửa và xoá được hàng %s",
    (role) => {
      expect(buttonsOf(GuildRole.GUILD_LEADER, role)).toEqual({
        canEdit: true,
        canDelete: true,
      });
    }
  );

  it.each([GuildRole.GUILD_LEADER, GuildRole.ADMIN])(
    "Đương Gia chỉ xem được hàng %s, và được nói vì sao",
    (role) => {
      expect(memberAccess(GuildRole.GUILD_LEADER, memberWith(role))).toEqual({
        canEdit: false,
        canDelete: false,
        viewOnlyReason: "Chỉ ADMIN sửa được hàng của Đương Gia và ADMIN",
      });
    }
  );

  it("Quản lý sửa được hàng Member nhưng không xoá được", () => {
    expect(buttonsOf(GuildRole.MANAGER, GuildRole.MEMBER)).toEqual({
      canEdit: true,
      canDelete: false,
    });
  });

  it.each([GuildRole.MANAGER, GuildRole.GUILD_LEADER, GuildRole.ADMIN])(
    "Quản lý chỉ xem được hàng %s",
    (role) => {
      expect(memberAccess(GuildRole.MANAGER, memberWith(role))).toEqual({
        canEdit: false,
        canDelete: false,
        viewOnlyReason:
          "Quản lý chỉ sửa được hàng của bang chúng, không sửa hàng của Quản lý, Đương Gia hay ADMIN",
      });
    }
  );

  it("chưa biết vai người xem thì chỉ xem, không hiện nút ghi nào", () => {
    expect(buttonsOf(undefined, GuildRole.MEMBER)).toEqual({
      canEdit: false,
      canDelete: false,
    });
  });

  it("Member không ghi được gì", () => {
    expect(buttonsOf(GuildRole.MEMBER, GuildRole.MEMBER)).toEqual({
      canEdit: false,
      canDelete: false,
    });
  });
});
