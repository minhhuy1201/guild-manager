import { describe, expect, it } from "vitest";
import type { GuildSummary } from "@guild/shared/schemas";

import { isInActiveGuild } from "../is-in-active-guild";

const GIANG_HO = { id: "giang-ho" } as GuildSummary;
const LON_TON = { id: "lon-ton" } as GuildSummary;

describe("isInActiveGuild", () => {
  it("is true when the character's Guild is the active one", () => {
    expect(isInActiveGuild({ homeGuild: GIANG_HO, activeGuild: GIANG_HO })).toBe(true);
  });

  it("is false in another Guild", () => {
    expect(isInActiveGuild({ homeGuild: GIANG_HO, activeGuild: LON_TON })).toBe(false);
  });

  it("is false without a character", () => {
    expect(isInActiveGuild({ homeGuild: null, activeGuild: GIANG_HO })).toBe(false);
  });
});
