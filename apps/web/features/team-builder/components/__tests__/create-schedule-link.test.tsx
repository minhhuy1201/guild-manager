// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Capability, GuildRole } from "@guild/shared/enums";

import { CreateScheduleLink } from "../create-schedule-link";

const session = vi.hoisted(() => ({ data: undefined as unknown }));

vi.mock("@/features/auth", () => ({
  useSession: () => ({ data: session.data }),
}));

afterEach(() => {
  cleanup();
  session.data = undefined;
});

const managerWith = (capability: Capability) => ({
  role: GuildRole.MANAGER,
  capabilities: [capability],
});

const linkName = { name: "Tạo lịch đánh" };

describe("CreateScheduleLink", () => {
  it("có quyền Lịch trận thì dẫn sang trang thiết lập", () => {
    session.data = managerWith(Capability.SCHEDULE);

    render(<CreateScheduleLink />);

    expect(screen.getByRole("link", linkName).getAttribute("href")).toBe("/thiet-lap");
  });

  it("chỉ có quyền Xếp team thì không có link", () => {
    session.data = managerWith(Capability.TEAM_BUILDER);

    render(<CreateScheduleLink />);

    expect(screen.queryByRole("link")).toBeNull();
  });

  it("phiên chưa tải xong thì không có link", () => {
    render(<CreateScheduleLink />);

    expect(screen.queryByRole("link")).toBeNull();
  });
});
