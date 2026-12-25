// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuildClass, GUILD_ROLE_LABEL, GuildRole } from "@guild/shared/enums";
import type { GuildMember } from "@guild/shared/schemas";

import { Table, TableBody } from "@/components/ui/table";
import { MemberRow } from "../components/member-row";
import type { MemberAccess } from "../lib/member-access";

afterEach(cleanup);

/** The lock reason handed to every row; the row shows whatever `memberAccess` chose. */
const LOCK = "Chỉ ADMIN sửa được hàng của Đương Gia và ADMIN";

const MEMBER: GuildMember = {
  id: "m1",
  name: "Mèo Mập",
  guildClass: GuildClass.THIET_Y,
  guildId: "giang-ho",
  role: GuildRole.MEMBER,
  discordId: "42",
  discordUsername: "meomap",
  lastLoginAt: null,
  capabilities: [],
  grantedCommands: [],
};

/**
 * Render one member row inside a real table.
 * @param member - Member the row displays
 * @returns The testing-library render result
 */
function renderRow(
  member: GuildMember = MEMBER,
  access: MemberAccess = { canEdit: true, canDelete: true, viewOnlyReason: LOCK }
) {
  return render(
    <Table>
      <TableBody>
        <MemberRow
          member={member}
          access={access}
          onBonds={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
        />
      </TableBody>
    </Table>
  );
}

describe("MemberRow - cột quyền", () => {
  it("hiển thị quyền dạng badge chỉ để đọc", () => {
    renderRow();
    const badge = screen.getByText(GUILD_ROLE_LABEL[GuildRole.MEMBER]);
    expect(badge.dataset.slot).toBe("badge");
  });

  it("không còn ô chọn quyền trong bảng", () => {
    renderRow();
    expect(screen.queryByLabelText(`Quyền của ${MEMBER.name}`)).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("Quản lý có badge riêng để thấy ai lo việc gì", () => {
    renderRow({ ...MEMBER, role: GuildRole.MANAGER });
    expect(
      screen.getByText(GUILD_ROLE_LABEL[GuildRole.MANAGER]).dataset.slot
    ).toBe("badge");
    expect(GUILD_ROLE_LABEL[GuildRole.MANAGER]).toBe("Quản lý");
  });

  it("hiển thị nhãn Đương Gia", () => {
    renderRow({ ...MEMBER, role: GuildRole.GUILD_LEADER });
    expect(screen.getByText("Đương Gia").dataset.slot).toBe("badge");
  });

  it("hiển thị nhãn quyền quản trị", () => {
    renderRow({ ...MEMBER, role: GuildRole.ADMIN });
    expect(
      screen.getByText(GUILD_ROLE_LABEL[GuildRole.ADMIN])
    ).not.toBeNull();
  });
});

describe("MemberRow - hàng ADMIN", () => {
  it("nút xoá hàng ADMIN không bị khoá: API mới biết đây có phải ADMIN cuối cùng của liên đoàn", () => {
    renderRow({ ...MEMBER, role: GuildRole.ADMIN });
    const button = screen.getByRole("button", { name: `Xoá ${MEMBER.name}` });
    expect(button.hasAttribute("disabled")).toBe(false);
  });
});

describe("MemberRow - quyền của người xem", () => {
  it("Quản lý xem hàng Member: sửa được, không có nút xoá", () => {
    renderRow(MEMBER, {
      canEdit: true,
      canDelete: false,
      viewOnlyReason: LOCK,
    });

    expect(screen.getByRole("button", { name: `Sửa ${MEMBER.name}` })).not.toBeNull();
    expect(screen.queryByRole("button", { name: `Xoá ${MEMBER.name}` })).toBeNull();
  });

  it("hàng chỉ xem: không có nút sửa/xoá, chỉ có dấu khoá bấm được để đọc vì sao", () => {
    renderRow({ ...MEMBER, role: GuildRole.ADMIN }, {
      canEdit: false,
      canDelete: false,
      viewOnlyReason: LOCK,
    });

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe(LOCK);
  });

  it("hàng chỉ xem vẫn hiện đủ thông tin, kể cả badge vai", () => {
    renderRow({ ...MEMBER, role: GuildRole.MANAGER }, {
      canEdit: false,
      canDelete: false,
      viewOnlyReason: LOCK,
    });

    expect(screen.getByText(MEMBER.name)).not.toBeNull();
    expect(screen.getByText(GUILD_ROLE_LABEL[GuildRole.MANAGER])).not.toBeNull();
  });
});
