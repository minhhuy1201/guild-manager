import { describe, expect, it } from "vitest";
import { GuildRole } from "@guild/shared/enums";

import { linkedGuildTarget } from "../linked-guild-target";

const active = { id: "kim-long", name: "Kim Long", isLinked: true };
const guilds = [active, { id: "lon-ton", name: "Lon Ton", isLinked: true }];

describe("linkedGuildTarget", () => {
  it("chuyển Admin sang bang của link", () => {
    expect(linkedGuildTarget(GuildRole.ADMIN, active, guilds, "lon-ton")).toBe("lon-ton");
  });

  it("không chuyển khi Admin đã ở bang đó", () => {
    expect(linkedGuildTarget(GuildRole.ADMIN, active, guilds, "kim-long")).toBeNull();
  });

  it("bỏ qua slug không có trong danh sách", () => {
    expect(linkedGuildTarget(GuildRole.ADMIN, active, guilds, "la-hoac")).toBeNull();
  });

  it("không chuyển người không phải Admin", () => {
    expect(linkedGuildTarget(GuildRole.MEMBER, active, guilds, "lon-ton")).toBeNull();
  });
});
