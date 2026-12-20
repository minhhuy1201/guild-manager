import { describe, expect, it } from "vitest";

import {
  manualAnnouncementContent,
  manualImageName,
  resolveManualLinks,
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
  it("dùng đúng cú pháp mention của Discord để dán vào là ping", () => {
    const text = manualAnnouncementContent(SESSION, null, NOW, {
      guildRoleId: "111",
      baoBanChannelId: "222",
    });

    expect(text).toContain("<@&111>");
    expect(text).toContain("<#222>");
    expect(text).toContain("SCRIM 20:30 19/08 TỐI NAY - 2 TRẬN");
  });
});

describe("resolveManualLinks", () => {
  it("đủ role và kênh thì sẵn sàng sinh text", () => {
    expect(
      resolveManualLinks({ guildRoleId: "111", baoBanChannelId: "222" })
    ).toEqual({
      kind: "ready",
      links: { guildRoleId: "111", baoBanChannelId: "222" },
    });
  });

  it("thiếu role thì báo thiếu role bang", () => {
    expect(
      resolveManualLinks({ guildRoleId: null, baoBanChannelId: "222" })
    ).toEqual({ kind: "missing", missing: ["role bang"] });
  });

  it("thiếu kênh thì báo thiếu kênh Báo bận", () => {
    expect(
      resolveManualLinks({ guildRoleId: "111", baoBanChannelId: null })
    ).toEqual({ kind: "missing", missing: ["kênh Báo bận"] });
  });

  it("thiếu cả hai thì báo cả hai", () => {
    expect(
      resolveManualLinks({ guildRoleId: null, baoBanChannelId: null })
    ).toEqual({ kind: "missing", missing: ["role bang", "kênh Báo bận"] });
  });
});

describe("manualImageName", () => {
  it("đặt tên ảnh như bot upload, đánh số từ 1", () => {
    expect(manualImageName(0)).toBe("doi-hinh-1.webp");
  });
});
