import { describe, expect, it } from "vitest";

import {
  changedCount,
  channelPickOptions,
  rolePickOptions,
} from "../discord-picks";

const ROLES = [
  { id: "1", name: "Giang Hồ" },
  { id: "2", name: "Lon Ton" },
];

const CHANNELS = [
  { id: "10", name: "bang-chien", category: "Bang hội" },
  { id: "11", name: "chung", category: null },
];

describe("rolePickOptions", () => {
  it("mỗi role của server một lựa chọn, theo thứ tự server", () => {
    expect(rolePickOptions(ROLES, "1")).toEqual([
      { id: "1", label: "@Giang Hồ" },
      { id: "2", label: "@Lon Ton" },
    ]);
  });

  // Saving again must not silently drop a role picked before it was deleted in Discord.
  it("role đã chọn mà không còn trên server vẫn hiện, nói rõ đã mất", () => {
    expect(rolePickOptions(ROLES, "9")).toEqual([
      { id: "9", label: "Role không còn trên server (9)" },
      { id: "1", label: "@Giang Hồ" },
      { id: "2", label: "@Lon Ton" },
    ]);
  });
});

describe("channelPickOptions", () => {
  it("tên kênh kèm danh mục khi có", () => {
    expect(channelPickOptions(CHANNELS, null)).toEqual([
      { id: "10", label: "#bang-chien · Bang hội" },
      { id: "11", label: "#chung" },
    ]);
  });

  it("kênh đã chọn mà bot không thấy nữa vẫn hiện, nói rõ", () => {
    expect(channelPickOptions(CHANNELS, "99")[0]).toEqual({
      id: "99",
      label: "Kênh bot không thấy (99)",
    });
  });
});

describe("changedCount", () => {
  it("đếm số ô khác giá trị đã lưu", () => {
    expect(
      changedCount({ a: "1", b: null, c: "3" }, { a: "1", b: "2", c: null })
    ).toBe(2);
  });

  it("không đổi gì thì 0", () => {
    expect(changedCount({ a: "1" }, { a: "1" })).toBe(0);
  });
});
