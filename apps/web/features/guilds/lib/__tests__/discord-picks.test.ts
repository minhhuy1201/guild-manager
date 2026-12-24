import { BotChannelPurpose } from "@guild/shared/enums";
import type { DiscordChannelOption } from "@guild/shared/schemas";
import { describe, expect, it } from "vitest";

import {
  changedCount,
  channelPickOptions,
  classChannelPickOptions,
  rolePickOptions,
} from "../discord-picks";

const ROLES = [
  { id: "1", name: "Giang Hồ" },
  { id: "2", name: "Lon Ton" },
];

const CHANNELS: DiscordChannelOption[] = [
  { id: "10", name: "bang-chien", kind: "text", category: "Bang hội" },
  { id: "11", name: "chung", kind: "announcement", category: null },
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
    expect(channelPickOptions(BotChannelPurpose.BANG_CHIEN, CHANNELS, null)).toEqual([
      { id: "10", label: "#bang-chien", detail: "Bang hội" },
      { id: "11", label: "#chung" },
    ]);
  });

  it("kênh đã chọn mà bot không thấy nữa vẫn hiện, nói rõ", () => {
    expect(channelPickOptions(BotChannelPurpose.BANG_CHIEN, CHANNELS, "99")[0]).toEqual({
      id: "99",
      label: "Kênh bot không thấy (99)",
    });
  });
});

describe("channelPickOptions by purpose", () => {
  const WITH_FORUMS: DiscordChannelOption[] = [
    ...CHANNELS,
    { id: "20", name: "kham-acc", kind: "forum", category: null },
    { id: "21", name: "anh", kind: "media", category: null },
  ];
  const MENTION_ONLY = [
    BotChannelPurpose.KHAM_ACC,
    BotChannelPurpose.NGHICH_THUY_HAN,
    BotChannelPurpose.BAO_BAN,
  ];
  const POSTED_TO = Object.values(BotChannelPurpose).filter(
    (purpose) => !MENTION_ONLY.includes(purpose)
  );

  it.each(MENTION_ONLY)("%s liệt kê cả forum và media", (purpose) => {
    expect(channelPickOptions(purpose, WITH_FORUMS, null).map((o) => o.id)).toEqual([
      "10",
      "11",
      "20",
      "21",
    ]);
  });

  it.each(POSTED_TO)("%s không liệt kê forum và media", (purpose) => {
    expect(channelPickOptions(purpose, WITH_FORUMS, null).map((o) => o.id)).toEqual([
      "10",
      "11",
    ]);
  });

  it("forum đã lưu cho Khám acc hiện đúng tên, không phải 'Kênh bot không thấy'", () => {
    expect(channelPickOptions(BotChannelPurpose.KHAM_ACC, WITH_FORUMS, "20")).toContainEqual({
      id: "20",
      label: "#kham-acc",
    });
  });
});

describe("classChannelPickOptions", () => {
  const EVERY_KIND: DiscordChannelOption[] = [
    ...CHANNELS,
    { id: "20", name: "cuu-linh", kind: "forum", category: "Lưu phái" },
    { id: "21", name: "anh", kind: "media", category: null },
  ];

  it("liệt kê cả text, announcement, forum và media", () => {
    expect(classChannelPickOptions(EVERY_KIND, null)).toEqual([
      { id: "10", label: "#bang-chien", detail: "Bang hội" },
      { id: "11", label: "#chung" },
      { id: "20", label: "#cuu-linh", detail: "Lưu phái" },
      { id: "21", label: "#anh" },
    ]);
  });

  it("kênh đã chọn mà bot không thấy nữa vẫn hiện, nói rõ", () => {
    expect(classChannelPickOptions(EVERY_KIND, "99")[0]).toEqual({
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
