import { describe, expect, it } from "vitest";
import { GuildRole } from "@guild/shared/enums";

import { roleOptionsFor } from "../lib/role-options";

describe("roleOptionsFor", () => {
  it("Admin chọn được mọi vai, kể cả Đương Gia", () => {
    expect(roleOptionsFor(GuildRole.ADMIN)).toEqual([
      GuildRole.MEMBER,
      GuildRole.MANAGER,
      GuildRole.GUILD_LEADER,
      GuildRole.ADMIN,
    ]);
  });

  it("Đương Gia chỉ chọn bang chúng hoặc Quản lý", () => {
    expect(roleOptionsFor(GuildRole.GUILD_LEADER)).toEqual([
      GuildRole.MEMBER,
      GuildRole.MANAGER,
    ]);
  });

  it.each([GuildRole.MANAGER, GuildRole.MEMBER, undefined])(
    "%s không chọn được vai nào",
    (role) => {
      expect(roleOptionsFor(role)).toEqual([]);
    }
  );
});
