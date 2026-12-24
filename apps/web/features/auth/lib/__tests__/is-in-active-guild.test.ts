import { describe, expect, it } from "vitest";
import type { GuildSummary } from "@guild/shared/schemas";

import { isInActiveGuild, isVisitingGuild } from "../is-in-active-guild";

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

describe("isVisitingGuild", () => {
  it("is true only for a character looking at another Guild", () => {
    expect(isVisitingGuild({ homeGuild: GIANG_HO, activeGuild: LON_TON })).toBe(true);
    expect(isVisitingGuild({ homeGuild: GIANG_HO, activeGuild: GIANG_HO })).toBe(false);
  });

  it("is false without a character, which has no Guild of its own to be away from", () => {
    expect(isVisitingGuild({ homeGuild: null, activeGuild: GIANG_HO })).toBe(false);
  });
});
