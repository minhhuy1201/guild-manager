import { describe, expect, it } from "vitest";
import { Capability, GrantableCommand, GuildClass, GuildRole } from "@guild/shared/enums";
import type { MemberSnapshot } from "@guild/shared/schemas";

import { auditActionLabel } from "../lib/audit-action-label";
import { describeAuditChange } from "../lib/audit-change";
import { dayHeadings, formatAuditTime } from "../lib/audit-day";

const guilds = [
  { id: "giang-ho", name: "Mèo Mập Giang Hồ" },
  { id: "lon-ton", name: "Lon Ton" },
];

const member: MemberSnapshot = {
  name: "Mèo Một",
  guildClass: GuildClass.TO_VAN,
  role: GuildRole.MEMBER,
  capabilities: [],
  grantedCommands: [],
  discordId: null,
  guildId: "giang-ho",
};

describe("auditActionLabel", () => {
  it("dịch route có nhãn, route lạ trả null", () => {
    expect(auditActionLabel("PATCH /api/characters/:id")).toBe("Sửa thành viên");
    expect(auditActionLabel("GET /api/audit")).toBeNull();
    expect(auditActionLabel("/thong-bao")).toBeNull();
    expect(auditActionLabel("constructor")).toBeNull();
  });
});

describe("dayHeadings", () => {
  const at = (id: string, iso: string) => ({ id, at: iso });

  it("hai dòng cùng ngày Việt Nam chung một tiêu đề dù khác ngày UTC", () => {
    const headings = dayHeadings(
      [at("a", "2026-12-20T01:00:00.000Z"), at("b", "2026-12-19T18:00:00.000Z")],
      new Date("2026-12-25T05:00:00.000Z")
    );

    expect([...headings]).toEqual([["a", "20/12/2026"]]);
  });

  it("'Hôm nay' và 'Hôm qua' đúng quanh nửa đêm Việt Nam", () => {
    // 00:30 on 25/12 in Vietnam, still 24/12 in UTC.
    const headings = dayHeadings(
      [
        at("today", "2026-12-24T17:10:00.000Z"),
        at("yesterday", "2026-12-24T16:50:00.000Z"),
        at("older", "2026-12-23T16:50:00.000Z"),
      ],
      new Date("2026-12-24T17:30:00.000Z")
    );

    expect([...headings]).toEqual([
      ["today", "Hôm nay"],
      ["yesterday", "Hôm qua"],
      ["older", "23/12/2026"],
    ]);
  });

  it("giờ đọc theo Việt Nam", () => {
    expect(formatAuditTime("2026-12-24T17:10:00.000Z")).toBe("00:10");
  });
});

describe("describeAuditChange", () => {
  it("sửa thành viên chỉ liệt kê mục đã đổi, bằng nhãn tiếng Việt", () => {
    const change = describeAuditChange(
      member,
      {
        ...member,
        role: GuildRole.MANAGER,
        guildClass: GuildClass.THIET_Y,
        capabilities: [Capability.TEAM_BUILDER, Capability.POV],
        grantedCommands: [GrantableCommand.THONG_BAO],
      },
      guilds
    );

    expect(change).toEqual({
      title: "Thay đổi",
      lines: [
        "Lưu phái: Tố Vấn, thành Thiết Y",
        "Vai trò: Bang chúng, thành Quản lý",
        "Quyền: Không có, thành Xếp team, POV",
        "Lệnh: Không có, thành /thong-bao",
      ],
    });
  });

  it("đổi bang hiện tên bang", () => {
    expect(describeAuditChange(member, { ...member, guildId: "lon-ton" }, guilds)?.lines).toEqual([
      "Bang: Mèo Mập Giang Hồ, thành Lon Ton",
    ]);
  });

  it.each([
    ["tạo", null, member, "Thành viên mới"],
    ["xoá", member, null, "Thành viên đã xoá"],
  ])("%s thành viên hiện đủ thông tin", (_name, before, after, title) => {
    expect(describeAuditChange(before, after, guilds)).toEqual({
      title,
      lines: [
        "Tên: Mèo Một",
        "Lưu phái: Tố Vấn",
        "Vai trò: Bang chúng",
        "Quyền: Không có",
        "Lệnh: Không có",
        "Discord ID: Không có",
        "Bang: Mèo Mập Giang Hồ",
      ],
    });
  });

  it("đổi Bond hiện tên được thêm và tên bị gỡ", () => {
    expect(describeAuditChange(["An", "Bình"], ["Bình", "Cường"], guilds)?.lines).toEqual([
      "Thêm: Cường",
      "Gỡ: An",
    ]);
  });

  it("không mục nào đổi thì nói rõ", () => {
    expect(describeAuditChange(member, member, guilds)?.lines).toEqual([
      "Không mục nào thay đổi.",
    ]);
  });

  it.each([
    [{ role: "MEMBER" }, { role: "MANAGER" }],
    [null, null],
    [undefined, undefined],
    [member, ["An"]],
  ])("trả null khi không khớp schema", (before, after) => {
    expect(describeAuditChange(before, after, guilds)).toBeNull();
  });
});
