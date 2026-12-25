// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BotChannelPurpose, GuildClass } from "@guild/shared/enums";
import type { GuildDiscordConfig } from "@guild/shared/schemas";

import { hasUnsavedWork } from "@/hooks/use-unsaved-work";
import { ApiError } from "@/lib/api-client";

const m = vi.hoisted(() => ({
  updateGuild: vi.fn(),
  updateClasses: vi.fn(),
  recover: vi.fn(() => false),
  toastSuccess: vi.fn(),
}));

/**
 * A settled query holding data.
 * @param data - What the query resolved to
 * @returns The query shape the panel reads
 */
function query(data: unknown) {
  return { data, isPending: false, isError: false, error: null, refetch: vi.fn() };
}

const CONFIG: GuildDiscordConfig = {
  guildId: "giang-ho",
  guildName: "Mèo Mập Giang Hồ",
  roleId: "1",
  channels: Object.fromEntries(
    Object.values(BotChannelPurpose).map((purpose) => [purpose, null])
  ) as GuildDiscordConfig["channels"],
  classChannels: Object.fromEntries(
    Object.values(GuildClass).map((guildClass) => [guildClass, null])
  ) as GuildDiscordConfig["classChannels"],
};
const CLASS_ROLES = Object.fromEntries(Object.values(GuildClass).map((c) => [c, null]));

vi.mock("../hooks/use-guild-discord", () => ({
  useGuildDiscordConfig: () => query(CONFIG),
  useClassRoles: () => query(CLASS_ROLES),
  useDiscordServerOptions: () =>
    query({
      roles: [
        { id: "1", name: "Giang Hồ" },
        { id: "2", name: "Lon Ton" },
      ],
      channels: [
        { id: "9", name: "bang-chien", kind: "text", category: null },
        { id: "20", name: "kham-acc", kind: "forum", category: null },
      ],
    }),
  useUpdateGuildDiscordConfig: () => ({ isPending: false, mutateAsync: m.updateGuild }),
  useUpdateClassRoles: () => ({ isPending: false, mutateAsync: m.updateClasses }),
}));
vi.mock("@/hooks/use-session-recovery", () => ({ useSessionRecovery: () => m.recover }));
vi.mock("@/components/shared/toast", () => ({
  toastSuccess: m.toastSuccess,
  toastError: vi.fn(),
}));
// The Base UI select needs a real pointer to open; a native select keeps the test on the panel's logic.
vi.mock("../components/discord-pick-field", () => ({
  DiscordPickField: (props: {
    id: string;
    label: string;
    value: string | null;
    options: { id: string; label: string }[];
    onChange: (next: string | null) => void;
  }) => (
    <label>
      {props.label}
      <select
        data-testid={props.id}
        value={props.value ?? ""}
        onChange={(event) => props.onChange(event.target.value || null)}
      >
        <option value="">Chưa chọn</option>
        {props.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  ),
}));

import { GuildDiscordPanel } from "../components/guild-discord-panel";

/**
 * Pick a value in one dropdown.
 * @param id - The dropdown's id
 * @param value - The option id, empty for "Chưa chọn"
 */
function pick(id: string, value: string) {
  fireEvent.change(screen.getByTestId(id), { target: { value } });
}

afterEach(() => {
  cleanup();
});

describe("GuildDiscordPanel save", () => {
  it("chưa sửa gì thì không có thanh lưu", () => {
    render(<GuildDiscordPanel isAdmin />);

    expect(screen.queryByText(/thay đổi chưa lưu/)).toBeNull();
  });

  it("có thay đổi chưa lưu thì báo có bản nháp và trình duyệt cảnh báo khi rời", () => {
    render(<GuildDiscordPanel isAdmin />);
    expect(hasUnsavedWork()).toBe(false);

    pick("guild-role", "2");

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(hasUnsavedWork()).toBe(true);
  });

  it("kênh forum chỉ có trong ô Khám acc, Nghịch Thuỷ Hàn và Báo bận", () => {
    render(<GuildDiscordPanel isAdmin />);

    const hasForum = (purpose: BotChannelPurpose) =>
      within(screen.getByTestId(`guild-channel-${purpose}`)).queryByText("#kham-acc") !== null;
    const withForum = Object.values(BotChannelPurpose).filter(hasForum);

    expect(withForum.toSorted()).toEqual(
      [
        BotChannelPurpose.KHAM_ACC,
        BotChannelPurpose.NGHICH_THUY_HAN,
        BotChannelPurpose.BAO_BAN,
      ].toSorted()
    );
  });

  it("đổi role bang: thanh lưu đếm một thay đổi, Lưu gửi role mới rồi báo thành công", async () => {
    m.updateGuild.mockResolvedValue(undefined);
    render(<GuildDiscordPanel isAdmin />);

    pick("guild-role", "2");

    expect(screen.getByText("1 thay đổi chưa lưu")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));

    await waitFor(() =>
      expect(m.updateGuild).toHaveBeenCalledWith({
        roleId: "2",
        channels: CONFIG.channels,
        classChannels: CONFIG.classChannels,
      })
    );
    expect(m.updateClasses).not.toHaveBeenCalled();
    expect(m.toastSuccess).toHaveBeenCalledWith("Đã lưu cấu hình Discord.");
  });

  it("Admin sửa cả role phái: lưu cả hai khối, thay đổi cộng dồn", async () => {
    m.updateGuild.mockResolvedValue(undefined);
    m.updateClasses.mockResolvedValue(undefined);
    render(<GuildDiscordPanel isAdmin />);

    pick("guild-role", "2");
    pick(`class-role-${GuildClass.CUU_LINH}`, "1");

    expect(screen.getByText("2 thay đổi chưa lưu")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));

    await waitFor(() => expect(m.updateClasses).toHaveBeenCalledTimes(1));
    expect(m.updateClasses).toHaveBeenCalledWith({ ...CLASS_ROLES, [GuildClass.CUU_LINH]: "1" });
  });

  it("Huỷ bỏ mọi lựa chọn chưa lưu", () => {
    render(<GuildDiscordPanel isAdmin />);

    pick("guild-role", "2");
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));

    expect(screen.queryByText(/thay đổi chưa lưu/)).toBeNull();
    expect((screen.getByTestId("guild-role") as HTMLSelectElement).value).toBe("1");
  });

  it("backend từ chối thì hiện lời của backend và giữ lựa chọn để sửa", async () => {
    m.updateGuild.mockRejectedValue(
      new ApiError("Role này đang là role của bang khác. Mỗi bang cần một role riêng.", 409)
    );
    render(<GuildDiscordPanel isAdmin />);

    pick("guild-role", "2");
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));

    expect(
      await screen.findByText("Role này đang là role của bang khác. Mỗi bang cần một role riêng.")
    ).not.toBeNull();
    expect(m.toastSuccess).not.toHaveBeenCalled();
    expect((screen.getByTestId("guild-role") as HTMLSelectElement).value).toBe("2");
  });

  it("phiên hết hạn thì để hook khôi phục phiên xử lý, không hiện lỗi lưu", async () => {
    m.updateGuild.mockRejectedValue(new ApiError("Hết phiên", 401));
    m.recover.mockReturnValueOnce(true);
    render(<GuildDiscordPanel isAdmin />);

    pick("guild-role", "2");
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));

    await waitFor(() => expect(m.recover).toHaveBeenCalled());
    expect(screen.queryByText("Hết phiên")).toBeNull();
  });

  it("chọn kênh: gửi kèm kênh vừa chọn, các kênh khác giữ nguyên", async () => {
    m.updateGuild.mockResolvedValue(undefined);
    render(<GuildDiscordPanel isAdmin={false} />);
    const [purpose] = Object.values(BotChannelPurpose);

    pick(`guild-channel-${purpose}`, "9");
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));

    await waitFor(() =>
      expect(m.updateGuild).toHaveBeenCalledWith({
        roleId: "1",
        channels: { ...CONFIG.channels, [purpose]: "9" },
        classChannels: CONFIG.classChannels,
      })
    );
    expect(m.updateClasses).not.toHaveBeenCalled();
  });

  it("Đương Gia chọn kênh phái: đếm một thay đổi, Lưu gửi kèm kênh phái vừa chọn", async () => {
    m.updateGuild.mockResolvedValue(undefined);
    render(<GuildDiscordPanel isAdmin={false} />);

    pick(`class-channel-${GuildClass.TO_VAN}`, "20");

    expect(screen.getByText("1 thay đổi chưa lưu")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));

    await waitFor(() =>
      expect(m.updateGuild).toHaveBeenCalledWith({
        roleId: "1",
        channels: CONFIG.channels,
        classChannels: { ...CONFIG.classChannels, [GuildClass.TO_VAN]: "20" },
      })
    );
    expect(m.updateClasses).not.toHaveBeenCalled();
  });

  it("Huỷ trả kênh phái về giá trị đã lưu", () => {
    render(<GuildDiscordPanel isAdmin={false} />);
    const id = `class-channel-${GuildClass.TO_VAN}`;

    pick(id, "20");
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));

    expect(screen.queryByText(/thay đổi chưa lưu/)).toBeNull();
    expect((screen.getByTestId(id) as HTMLSelectElement).value).toBe("");
  });
});
