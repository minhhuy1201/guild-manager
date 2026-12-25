// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let homeGuildId: string | null = "giang-ho";
let activeGuildId = "giang-ho";
let isSessionPending = false;

vi.mock("@/features/auth", async () => ({
  ...(await vi.importActual<typeof import("@/features/auth/lib/is-in-active-guild")>(
    "@/features/auth/lib/is-in-active-guild"
  )),
  useSession: () => ({
    data: isSessionPending
      ? undefined
      : {
          character: homeGuildId && { id: "char-1" },
          homeGuild: homeGuildId && { id: homeGuildId },
          activeGuild: { id: activeGuildId },
        },
    isPending: isSessionPending,
  }),
}));
vi.mock("../hooks/use-attendance", () => ({
  useCharacters: () => ({ data: [] }),
}));
vi.mock("../components/auto-attend-toggle", () => ({
  AutoAttendToggle: () => <div data-testid="auto-attend" />,
}));
vi.mock("@/features/bonds", () => ({
  BondButton: () => <div data-testid="bond" />,
}));
vi.mock("../components/my-leave-banner", () => ({ MyLeaveBanner: () => null }));
vi.mock("../components/leave-dialog", () => ({ LeaveDialog: () => null }));

import { LeaveSection } from "../components/leave-section";

beforeEach(() => {
  homeGuildId = "giang-ho";
  activeGuildId = "giang-ho";
  isSessionPending = false;
});
afterEach(cleanup);

/** Whether the viewer's own leave button and Auto-attend switch are on screen. */
function expectOwnControls(isShown: boolean) {
  expect(screen.queryByRole("button", { name: /Xin nghỉ phép/ }) !== null).toBe(isShown);
  expect(screen.queryByTestId("auto-attend") !== null).toBe(isShown);
}

describe("LeaveSection", () => {
  it("shows in the viewer's own Guild", () => {
    render(<LeaveSection canManageOthers />);

    expectOwnControls(true);
    expect(screen.queryByTestId("bond")).not.toBeNull();
  });

  it("shows to an account without a character, as before, but with no Bond button", () => {
    homeGuildId = null;

    render(<LeaveSection canManageOthers />);

    expectOwnControls(true);
    expect(screen.queryByTestId("bond")).toBeNull();
  });

  it("is hidden in another Guild", () => {
    activeGuildId = "lon-ton";

    render(<LeaveSection canManageOthers />);

    expectOwnControls(false);
    expect(screen.queryByTestId("bond")).toBeNull();
  });

  it("is hidden while the session is loading", () => {
    isSessionPending = true;

    render(<LeaveSection canManageOthers />);

    expectOwnControls(false);
  });
});
