import { describe, expect, it } from "vitest";

import {
  FEDERATION_GUILDS,
  GUILD_PILLARS,
  JOIN_STEPS,
} from "../lib/guild-info";

describe("guild-info", () => {
  it("hai bang theo đúng thứ tự", () => {
    expect(FEDERATION_GUILDS.map((guild) => guild.name)).toEqual([
      "Mèo Mập Giang Hồ",
      "Mèo Mập Lon Ton",
    ]);
  });

  it("mỗi bang có mô tả", () => {
    for (const guild of FEDERATION_GUILDS) {
      expect(guild.body.length).toBeGreaterThan(0);
    }
  });

  it("ba cột định hướng và ba bước tham gia", () => {
    expect(GUILD_PILLARS).toHaveLength(3);
    expect(JOIN_STEPS).toHaveLength(3);
  });
});
