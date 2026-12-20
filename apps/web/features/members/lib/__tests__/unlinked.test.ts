import { describe, expect, it } from "vitest";

import { isUnlinked } from "../unlinked";

describe("isUnlinked", () => {
  it("is true for a member without a Discord ID", () => {
    expect(isUnlinked({ discordId: null })).toBe(true);
  });

  it("is false once a Discord ID is set", () => {
    expect(isUnlinked({ discordId: "123456789012345678" })).toBe(false);
  });
});
