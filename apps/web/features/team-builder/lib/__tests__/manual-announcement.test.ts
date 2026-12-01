import { describe, expect, it } from "vitest";

import {
  manualAnnouncementContent,
  manualImageName,
} from "../manual-announcement";

/** A 20:30 scrim over two matches. */
const SESSION = {
  isGuildWar: false,
  dateTime: "2026-08-19T13:30:00.000Z",
  matchCount: 2,
};

/** The morning of the same day, so the headline reads "TỐI NAY". */
const NOW = new Date("2026-08-19T02:00:00.000Z");

describe("manualAnnouncementContent", () => {
  it("có id thật thì dùng đúng cú pháp mention của Discord để dán vào là ping", () => {
    const text = manualAnnouncementContent(SESSION, null, NOW, {
      guildRoleId: "111",
      baoBanChannelId: "222",
    });

    expect(text).toContain("<@&111>");
    expect(text).toContain("<#222>");
    expect(text).toContain("SCRIM 20:30 19/08 TỐI NAY - 2 TRẬN");
  });

  it("không có id thì viết mention thành tên, không để lộ id giả", () => {
    const text = manualAnnouncementContent(SESSION, "Đổi map", NOW, null);

    expect(text).toContain("@Bang");
    expect(text).toContain("#🤒│báo-bận");
    expect(text).not.toContain("preview-");
    expect(text).toContain("Đổi map");
  });
});

describe("manualImageName", () => {
  it("đặt tên ảnh như bot upload, đánh số từ 1", () => {
    expect(manualImageName(0)).toBe("doi-hinh-1.webp");
  });
});
