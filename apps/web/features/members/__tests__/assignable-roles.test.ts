import { describe, expect, it } from "vitest";
import { GuildRole } from "@guild/shared/enums";

import { assignableRoles } from "@guild/shared/lib";

describe("assignableRoles", () => {
  it("Admin chọn được mọi vai, kể cả Đương Gia", () => {
    expect(assignableRoles(GuildRole.ADMIN)).toEqual([
      GuildRole.MEMBER,
      GuildRole.MANAGER,
      GuildRole.GUILD_LEADER,
      GuildRole.ADMIN,
    ]);
  });

  it("Đương Gia chỉ chọn bang chúng hoặc Quản lý", () => {
    expect(assignableRoles(GuildRole.GUILD_LEADER)).toEqual([
      GuildRole.MEMBER,
      GuildRole.MANAGER,
    ]);
  });

  it.each([GuildRole.MANAGER, GuildRole.MEMBER, undefined])(
    "%s không chọn được vai nào",
    (role) => {
      expect(assignableRoles(role)).toEqual([]);
    }
  );
});
