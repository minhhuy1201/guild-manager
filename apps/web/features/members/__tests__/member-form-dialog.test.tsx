// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Capability,
  GrantableCommand,
  GuildClass,
  GuildRole,
} from "@guild/shared/enums";
import type { GuildMember } from "@guild/shared/schemas";

const m = vi.hoisted(() => ({
  update: vi.fn(),
  create: vi.fn(),
  viewerRole: { current: "ADMIN" as string },
  isClassSynced: { current: false },
  toastSuccess: vi.fn(),
}));

vi.mock("@/components/shared/toast", () => ({
  toastSuccess: m.toastSuccess,
  toastError: vi.fn(),
}));

vi.mock("../hooks/use-member-mutations", () => ({
  useUpdateMember: () => ({ mutateAsync: m.update }),
  useCreateMember: () => ({ mutateAsync: m.create }),
}));
vi.mock("../hooks/use-class-sync", () => ({
  useClassSync: () => ({ data: { isSynced: m.isClassSynced.current } }),
}));
vi.mock("@/features/auth", () => ({
  useSession: () => ({
    data: {
      discordId: "viewer",
      role: m.viewerRole.current,
      guilds: [
        { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true },
        { id: "lon-ton", name: "Mèo Mập Lon Ton", isLinked: true },
      ],
    },
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
// The class icons are next/image, which needs a mounted app router.
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { alt: string; src: string }) => <img alt={props.alt} />,
}));

import { MemberFormDialog } from "../components/member-form-dialog";

afterEach(cleanup);
beforeEach(() => {
  m.viewerRole.current = GuildRole.ADMIN;
  m.update.mockResolvedValue({});
});

const MEMBER: GuildMember = {
  id: "m1",
  name: "Mèo Mập",
  guildClass: GuildClass.THIET_Y,
  guildId: "giang-ho",
  role: GuildRole.MEMBER,
  discordId: "42",
  discordUsername: null,
  lastLoginAt: null,
  capabilities: [],
  grantedCommands: [],
};

/**
 * Open the dialog on a member.
 * @param member - Member being edited, null to create
 */
function renderDialog(member: GuildMember | null = MEMBER) {
  render(<MemberFormDialog open member={member} onOpenChange={vi.fn()} />);
}

/**
 * Pick a role in the role select.
 * @param label - Visible label of the role
 */
async function pickRole(label: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Quyền" }));
  const option = await screen.findByRole("option", { name: label });
  // Base UI commits an option on a click that follows a pointer press on it.
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

describe("MemberFormDialog - lưu phái đồng bộ từ Discord", () => {
  afterEach(() => {
    m.isClassSynced.current = false;
  });

  it("ghi chú hiện cạnh ô lưu phái khi đã cấu hình role phái", () => {
    m.isClassSynced.current = true;

    renderDialog();

    expect(screen.getByText(/Đồng bộ từ Discord/)).not.toBeNull();
  });

  it("không hiện ghi chú khi chưa cấu hình role phái", () => {
    renderDialog();

    expect(screen.queryByText(/Đồng bộ từ Discord/)).toBeNull();
  });
});

describe("MemberFormDialog - bang", () => {
  /**
   * Pick a Guild in the Guild select.
   * @param label - Visible name of the Guild
   */
  async function pickGuild(label: string) {
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Bang" }));
    const option = await screen.findByRole("option", { name: label });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
  }

  it("ADMIN chọn bang khác thì lưu kèm guildId và có ghi chú chuyển bang", async () => {
    renderDialog();
    expect(screen.queryByText(/Chuyển bang sẽ gỡ/)).toBeNull();

    await pickGuild("Mèo Mập Lon Ton");
    expect(screen.getByText(/Chuyển bang sẽ gỡ/)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0].input).toMatchObject({ guildId: "lon-ton" });
  });

  it.each([
    [GuildRole.MANAGER, true],
    [GuildRole.GUILD_LEADER, true],
    [GuildRole.MEMBER, false],
  ])("chuyển bang khi đang là %s: nhắc mất vai = %s", async (role, isWarned) => {
    renderDialog({ ...MEMBER, role });

    await pickGuild("Mèo Mập Lon Ton");

    expect(screen.queryByText(/mất các quyền được cấp/) !== null).toBe(isWarned);
  });

  it("không đổi bang thì không gửi guildId", async () => {
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0].input).not.toHaveProperty("guildId");
  });

  it.each([GuildRole.GUILD_LEADER, GuildRole.MANAGER])(
    "%s không có ô bang",
    (role) => {
      m.viewerRole.current = role;

      renderDialog();

      expect(screen.queryByRole("combobox", { name: "Bang" })).toBeNull();
    }
  );

  it("thêm thành viên mới không có ô bang: luôn vào bang đang chọn", () => {
    renderDialog(null);

    expect(screen.queryByRole("combobox", { name: "Bang" })).toBeNull();
  });
});

describe("MemberFormDialog - Grant", () => {
  it("không hiện checklist khi vai không phải Quản lý", () => {
    renderDialog();

    expect(screen.queryByText("Chức năng")).toBeNull();
    expect(screen.queryByText("Command Discord")).toBeNull();
  });

  it("chọn vai Quản lý thì hiện hai nhóm checklist, mặc định không tick gì", async () => {
    renderDialog();

    await pickRole("Quản lý");

    expect(screen.getByText("Chức năng")).not.toBeNull();
    expect(screen.getByText("Command Discord")).not.toBeNull();
    expect(screen.getAllByText("/khao-sat-luu-phai").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("checkbox")).toHaveLength(12);
    expect(screen.getByRole("checkbox", { name: "POV" })).not.toBeNull();
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box.getAttribute("aria-checked")).toBe("false");
    }
  });

  it("đổi vai khỏi Quản lý thì checklist biến mất", async () => {
    renderDialog({ ...MEMBER, role: GuildRole.MANAGER });
    expect(screen.getByText("Chức năng")).not.toBeNull();

    await pickRole("Bang chúng");

    expect(screen.queryByText("Chức năng")).toBeNull();
  });

  it("lưu vai Quản lý cùng đúng những ô đã tick", async () => {
    renderDialog();
    await pickRole("Quản lý");

    fireEvent.click(screen.getByRole("checkbox", { name: "Xếp team" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "/thong-bao" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0].input).toMatchObject({
      role: GuildRole.MANAGER,
      capabilities: [Capability.TEAM_BUILDER],
      grantedCommands: [GrantableCommand.THONG_BAO],
    });
  });

  it("không còn ô cấp quyền /cau-hinh-kenh", async () => {
    renderDialog();
    await pickRole("Quản lý");

    expect(screen.getByRole("checkbox", { name: "/thong-bao" })).toBeTruthy();
    expect(
      screen.queryByRole("checkbox", { name: "/cau-hinh-kenh" })
    ).toBeNull();
  });

  it("tick ô POV thì lưu Grant POV", async () => {
    renderDialog();
    await pickRole("Quản lý");

    fireEvent.click(screen.getByRole("checkbox", { name: "POV" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0].input).toMatchObject({
      role: GuildRole.MANAGER,
      capabilities: [Capability.POV],
    });
  });

  it("sửa Quản lý đang có: tick sẵn đúng Grant hiện tại", () => {
    renderDialog({
      ...MEMBER,
      role: GuildRole.MANAGER,
      capabilities: [Capability.CAT_RACE],
    });

    expect(
      screen
        .getByRole("checkbox", { name: "Đua mèo" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(
      screen
        .getByRole("checkbox", { name: "Xếp team" })
        .getAttribute("aria-checked")
    ).toBe("false");
  });

  it("không gửi Grant khi lưu một Member không đổi vai", async () => {
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    const { input } = m.update.mock.calls[0][0];
    expect(input).not.toHaveProperty("capabilities");
    expect(input).not.toHaveProperty("grantedCommands");
  });
});

describe("MemberFormDialog - vai Đương Gia", () => {
  it("Admin chọn được vai Đương Gia", async () => {
    renderDialog();

    await pickRole("Đương Gia");
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0].input).toMatchObject({
      role: GuildRole.GUILD_LEADER,
    });
  });

  it("Đương Gia chỉ thấy bang chúng và Quản lý trong ô chọn vai", async () => {
    m.viewerRole.current = GuildRole.GUILD_LEADER;
    renderDialog();

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Quyền" }));
    const options = await screen.findAllByRole("option");

    expect(options.map((option) => option.textContent)).toEqual([
      "Bang chúng",
      "Quản lý",
    ]);
  });

  it("Đương Gia phong Quản lý kèm Grant", async () => {
    m.viewerRole.current = GuildRole.GUILD_LEADER;
    renderDialog();

    await pickRole("Quản lý");
    fireEvent.click(screen.getByRole("checkbox", { name: "POV" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0].input).toMatchObject({
      role: GuildRole.MANAGER,
      capabilities: [Capability.POV],
    });
  });
});

describe("MemberFormDialog - người xem không phải Admin", () => {
  it("không thấy ô chọn vai lẫn checklist", () => {
    m.viewerRole.current = GuildRole.MANAGER;

    renderDialog({ ...MEMBER, role: GuildRole.MANAGER });

    expect(screen.queryByRole("combobox", { name: "Quyền" })).toBeNull();
    expect(screen.queryByText("Chức năng")).toBeNull();
  });

  it("lưu chỉ gửi tên, lưu phái và Discord ID", async () => {
    m.viewerRole.current = GuildRole.MANAGER;
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(Object.keys(m.update.mock.calls[0][0].input).sort()).toEqual([
      "discordId",
      "guildClass",
      "name",
    ]);
  });
});

describe("MemberFormDialog - toast", () => {
  it("sửa xong thì báo đã lưu thay đổi của thành viên", async () => {
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(m.toastSuccess).toHaveBeenCalledWith(
        "Đã lưu thay đổi cho Mèo Mập."
      )
    );
  });

  it("lưu lỗi thì không toast thành công", async () => {
    m.update.mockRejectedValue(new Error("Máy chủ đang bận."));
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await screen.findByText("Máy chủ đang bận.");
    expect(m.toastSuccess).not.toHaveBeenCalled();
  });
});

describe("MemberFormDialog - ADMIN và khoá vai", () => {
  const OTHER_ADMIN: GuildMember = { ...MEMBER, role: GuildRole.ADMIN };

  it("ADMIN của người khác không bị khoá ô chọn vai, dù danh sách bang chỉ có một ADMIN", () => {
    renderDialog(OTHER_ADMIN);

    const picker = screen.getByRole("combobox", { name: "Quyền" });
    expect(picker.hasAttribute("disabled")).toBe(false);
    expect(screen.queryByText(/ADMIN cuối cùng/)).toBeNull();
  });

  it("dòng của chính ADMIN đang xem vẫn khoá ô chọn vai", () => {
    renderDialog({ ...OTHER_ADMIN, discordId: "viewer" });

    const picker = screen.getByRole("combobox", { name: "Quyền" });
    expect(picker.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByText("Không thể tự đổi quyền của chính mình.")
    ).not.toBeNull();
  });

  it("API từ chối vì LAST_ADMIN thì hiện đúng câu của API, không toast thành công", async () => {
    const lastAdmin =
      "Đây là ADMIN cuối cùng. Hãy chỉ định một ADMIN khác trước khi hạ quyền hoặc xoá.";
    m.update.mockRejectedValue(new Error(lastAdmin));
    renderDialog(OTHER_ADMIN);

    await pickRole("Bang chúng");
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await screen.findByText(lastAdmin);
    expect(m.toastSuccess).not.toHaveBeenCalled();
  });
});
