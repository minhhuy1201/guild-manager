// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BotChannelPurpose, GUILD_CLASS_LABEL, GuildClass } from "@guild/shared/enums";
import type { GuildDiscordConfig } from "@guild/shared/schemas";

import { ApiError } from "@/lib/api-client";
import { GUILD_CLASS_IMAGE } from "@/lib/guild-class";

const q = vi.hoisted(() => ({
  config: { current: null as unknown },
  serverError: { current: null as unknown },
}));

/**
 * A settled query holding data, or failed with an error.
 * @param data - What the query resolved to
 * @param error - What it failed with, null when it succeeded
 * @returns The query shape the panel reads
 */
function query(data: unknown, error: unknown = null) {
  return {
    data: error ? undefined : data,
    isPending: false,
    isError: error !== null,
    error,
    refetch: vi.fn(),
  };
}

vi.mock("../hooks/use-guild-discord", () => ({
  useGuildDiscordConfig: () => query(q.config.current),
  // A disabled TanStack query stays pending with no data, which must not hold the tab on its skeleton.
  useClassRoles: (isEnabled: boolean) =>
    isEnabled
      ? query(Object.fromEntries(Object.values(GuildClass).map((c) => [c, null])))
      : { ...query(undefined), isPending: true },
  useDiscordServerOptions: () =>
    query(
      {
        roles: [{ id: "1", name: "Giang Hồ" }],
        channels: [
          { id: "7", name: "pov", kind: "text", category: "Bang chiến" },
        ],
      },
      q.serverError.current
    ),
  useUpdateGuildDiscordConfig: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdateClassRoles: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/use-session-recovery", () => ({
  useSessionRecovery: () => () => false,
}));

import { GuildDiscordPanel } from "../components/guild-discord-panel";

/**
 * Giang Hồ's configuration with no channel picked.
 * @param roleId - The Guild's role; null = not linked to Discord
 * @returns The configuration
 */
function config(roleId: string | null): GuildDiscordConfig {
  return {
    guildId: "giang-ho",
    guildName: "Mèo Mập Giang Hồ",
    roleId,
    channels: Object.fromEntries(
      Object.values(BotChannelPurpose).map((purpose) => [purpose, null])
    ) as GuildDiscordConfig["channels"],
    classChannels: Object.fromEntries(
      Object.values(GuildClass).map((guildClass) => [guildClass, null])
    ) as GuildDiscordConfig["classChannels"],
  };
}

afterEach(() => {
  cleanup();
  q.serverError.current = null;
});

describe("GuildDiscordPanel", () => {
  it("bang chưa nối Discord: hiện cảnh báo nêu tên bang", () => {
    q.config.current = config(null);

    render(<GuildDiscordPanel isAdmin />);

    expect(screen.getByRole("alert").textContent).toContain(
      "Mèo Mập Giang Hồ chưa nối Discord"
    );
  });

  it("bang đã nối Discord: không cảnh báo, có ô role bang và bảy ô kênh", () => {
    q.config.current = config("1");

    render(<GuildDiscordPanel isAdmin />);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Role bang")).not.toBeNull();
    expect(screen.getByLabelText("Kênh Bang chiến")).not.toBeNull();
    expect(screen.getByLabelText("Kênh POV")).not.toBeNull();
    expect(screen.getByText("Role phái")).not.toBeNull();
  });

  it("ô kênh Bang chiến nói rõ bot đăng cả đội hình lẫn tin nhắc điểm danh ở đó", () => {
    q.config.current = config("1");

    render(<GuildDiscordPanel isAdmin />);

    expect(
      screen.getByText("Bot đăng đội hình bang chiến và nhắc điểm danh ở đây.")
    ).not.toBeNull();
  });

  it("Admin: thấy cả khối Kênh phái lẫn khối Role phái, mỗi khối tám ô", () => {
    q.config.current = config("1");

    render(<GuildDiscordPanel isAdmin />);

    expect(screen.getByText("Kênh phái")).not.toBeNull();
    expect(screen.getByText("Role phái")).not.toBeNull();
    for (const guildClass of Object.values(GuildClass)) {
      expect(screen.getByLabelText(`Kênh ${GUILD_CLASS_LABEL[guildClass]}`)).not.toBeNull();
      expect(screen.getByLabelText(GUILD_CLASS_LABEL[guildClass])).not.toBeNull();
    }
  });

  it("Đương Gia: thấy role, kênh và Kênh phái của bang mình, không thấy khối Role phái", () => {
    q.config.current = config("1");

    render(<GuildDiscordPanel isAdmin={false} />);

    expect(screen.getByLabelText("Role bang")).not.toBeNull();
    expect(screen.getByLabelText("Kênh POV")).not.toBeNull();
    expect(screen.getByText("Kênh phái")).not.toBeNull();
    expect(screen.getByLabelText(`Kênh ${GUILD_CLASS_LABEL.TO_VAN}`)).not.toBeNull();
    expect(screen.queryByText("Role phái")).toBeNull();
  });

  // No field to type an id into: the tab only ever offers the server's own list.
  it("không đọc được Discord: chỉ báo lỗi của API, không hiện ô nào", () => {
    q.config.current = config("1");
    q.serverError.current = new ApiError(
      "Không lấy được danh sách role và kênh từ Discord.",
      502
    );

    render(<GuildDiscordPanel isAdmin />);

    expect(
      screen.getByText("Không lấy được danh sách role và kênh từ Discord.")
    ).not.toBeNull();
    expect(screen.queryByLabelText("Role bang")).toBeNull();
  });

  it("mỗi phái mang icon của phái đó, tên ô vẫn chỉ là tên phái", () => {
    q.config.current = config("1");

    render(<GuildDiscordPanel isAdmin />);

    for (const guildClass of Object.values(GuildClass)) {
      const field = screen.getByLabelText(GUILD_CLASS_LABEL[guildClass]);
      const label = document.querySelector(`label[for="${field.id}"]`);

      expect(label?.querySelector("img")?.getAttribute("src")).toContain(
        encodeURIComponent(GUILD_CLASS_IMAGE[guildClass])
      );
    }
  });

  it("ô kênh nói bot dùng kênh đó làm gì", () => {
    q.config.current = config("1");

    render(<GuildDiscordPanel isAdmin />);

    const hintId = screen
      .getByLabelText("Kênh POV")
      .getAttribute("aria-describedby");

    expect(document.getElementById(hintId ?? "")?.textContent).toBe(
      "Bot đăng POV mới nộp ở đây."
    );
  });

  it("kênh đã chọn hiện tên kèm danh mục", () => {
    const linked = config("1");
    q.config.current = {
      ...linked,
      channels: { ...linked.channels, [BotChannelPurpose.POV]: "7" },
    };

    render(<GuildDiscordPanel isAdmin />);

    expect(screen.getByLabelText("Kênh POV").textContent).toContain(
      "#pov · Bang chiến"
    );
  });
});
