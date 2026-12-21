// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { Guest } from "@guild/shared/schemas";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  guests: { current: {} as Record<string, unknown> },
}));

vi.mock("../../hooks/use-guests", () => ({
  useGuests: () => m.guests.current,
}));
vi.mock("../../hooks/use-guest-mutations", () => ({
  useCreateGuest: () => ({ mutateAsync: m.create }),
  useUpdateGuest: () => ({ mutateAsync: m.update }),
  useDeleteGuest: () => ({ mutateAsync: m.remove }),
}));
vi.mock("@/hooks/use-session-recovery", () => ({
  useSessionRecovery: () => () => false,
}));
vi.mock("@/components/shared/toast", () => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

import { GuestSection } from "../guest-section";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GUEST: Guest = {
  id: "g1",
  name: "Khách Một",
  guildClass: GuildClass.TO_VAN,
};

/**
 * A resolved query.
 * @param data - Its data
 */
function ready(data: unknown) {
  return { data, isPending: false, isError: false, error: null };
}

beforeEach(() => {
  m.guests.current = ready([GUEST]);
});

afterEach(cleanup);

describe("GuestSection", () => {
  it("lists the Guild's Guests on a scrim day", () => {
    render(<GuestSection isGuildWar={false} />);

    expect(screen.getByRole("region", { name: "Khách" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sửa khách Khách Một" })).toBeTruthy();
  });

  it("is absent on a Guild War day", () => {
    render(<GuestSection isGuildWar />);

    expect(screen.queryByRole("region", { name: "Khách" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm khách" })).toBeNull();
  });

  it("adds a Guest with the trimmed name and the picked class", async () => {
    m.create.mockResolvedValue({ ...GUEST, id: "g2", name: "Khách Hai" });
    render(<GuestSection isGuildWar={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Thêm khách" }));
    fireEvent.change(screen.getByLabelText("Tên"), {
      target: { value: "  Khách Hai  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(m.create).toHaveBeenCalledWith({
        name: "Khách Hai",
        guildClass: GuildClass.CUU_LINH,
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the API's message verbatim and keeps the form open", async () => {
    m.create.mockRejectedValue(new Error("Bang đã có khách trùng tên này."));
    render(<GuestSection isGuildWar={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Thêm khách" }));
    fireEvent.change(screen.getByLabelText("Tên"), {
      target: { value: "Khách Một" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    expect(
      await screen.findByText("Bang đã có khách trùng tên này.")
    ).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("edits a Guest from their card", async () => {
    m.update.mockResolvedValue({ ...GUEST, name: "Khách Mới" });
    render(<GuestSection isGuildWar={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Sửa khách Khách Một" }));
    const nameInput = screen.getByLabelText("Tên") as HTMLInputElement;
    expect(nameInput.value).toBe("Khách Một");
    fireEvent.change(nameInput, { target: { value: "Khách Mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(m.update).toHaveBeenCalledWith({
        id: "g1",
        input: { name: "Khách Mới", guildClass: GuildClass.TO_VAN },
      })
    );
  });

  it("saves the class picked in the select", async () => {
    m.update.mockResolvedValue(GUEST);
    render(<GuestSection isGuildWar={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Sửa khách Khách Một" }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Lưu phái" }));
    const option = await screen.findByRole("option", { name: "Cửu Linh" });
    // Base UI commits an option on a click that follows a pointer press on it.
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(m.update).toHaveBeenCalledWith({
        id: "g1",
        input: { name: "Khách Một", guildClass: GuildClass.CUU_LINH },
      })
    );
  });

  it("deletes a Guest only after the confirmation", async () => {
    m.remove.mockResolvedValue(undefined);
    render(<GuestSection isGuildWar={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Sửa khách Khách Một" }));
    fireEvent.click(screen.getByRole("button", { name: "Xoá khách" }));

    expect(await screen.findByText("Xoá khách Khách Một?")).toBeTruthy();
    expect(m.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Xoá khách" }));

    await waitFor(() => expect(m.remove).toHaveBeenCalledWith("g1"));
  });

  it("says the list is empty when the Guild has no Guest", () => {
    m.guests.current = ready([]);
    render(<GuestSection isGuildWar={false} />);

    expect(screen.getByText(/Chưa có khách/)).toBeTruthy();
  });
});
