// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { Character, OwnBond } from "@guild/shared/schemas";

const { api, toastSuccess, recoverSession } = vi.hoisted(() => ({
  api: { fetchOwnBonds: vi.fn(), addBond: vi.fn(), removeBond: vi.fn() },
  toastSuccess: vi.fn(),
  recoverSession: vi.fn(),
}));

vi.mock("../api/bonds-api", () => api);
vi.mock("@/hooks/use-session-recovery", () => ({
  useSessionRecovery: () => recoverSession,
}));
vi.mock("@/components/shared/toast", () => ({ toastSuccess }));

import { BondButton } from "../components/bond-button";

const guildClass = GuildClass.CUU_LINH;
const CHARACTERS: Character[] = [
  { id: "me", name: "Chính Tôi", guildClass },
  { id: "cat", name: "Mèo Mập", guildClass },
  { id: "dog", name: "Cún Con", guildClass },
];
const EMPTY = "Bạn chưa khai Nhất Tuyến Khiên với ai.";

/** What the fake server holds; the writes change it, so the refetch shows the result. */
let saved: OwnBond[] = [];

/** The Bond with one of the members above. */
function bondWith(id: string): OwnBond {
  const { name } = CHARACTERS.find((character) => character.id === id)!;

  return { characterId: id, name, guildClass };
}

/** Render the button and open its dialog. */
function openDialog() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BondButton characters={CHARACTERS} ownCharacterId="me" />
    </QueryClientProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Khai Nhất Tuyến Khiên" }));
}

/** Open the member picker once the Bonds have loaded. */
async function openPicker() {
  fireEvent.click(await screen.findByRole("button", { name: "Thành viên" }));
}

beforeEach(() => {
  saved = [];
  recoverSession.mockReturnValue(false);
  api.fetchOwnBonds.mockImplementation(async () => ({ ok: true, data: saved }));
  api.addBond.mockImplementation(async (id: string) => {
    saved = [...saved, bondWith(id)];
    return { ok: true, data: saved };
  });
  api.removeBond.mockImplementation(async (id: string) => {
    saved = saved.filter((bond) => bond.characterId !== id);
    return { ok: true, data: saved };
  });
});
afterEach(cleanup);

describe("BondButton", () => {
  it("chưa có Bond nào thì nói rõ", async () => {
    openDialog();

    expect(await screen.findByText(EMPTY)).toBeTruthy();
  });

  it("đang tải thì chưa hiện ô chọn hay danh sách rỗng", () => {
    api.fetchOwnBonds.mockReturnValue(new Promise(() => {}));

    openDialog();

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thành viên" })).toBeNull();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it("tải lỗi thì hiện nguyên văn câu của API", async () => {
    api.fetchOwnBonds.mockResolvedValue({
      ok: false,
      message: "Máy chủ đang bận.",
      statusCode: 500,
    });

    openDialog();

    expect(await screen.findByText("Máy chủ đang bận.")).toBeTruthy();
  });

  it("ô chọn không có chính mình và người đã có Bond", async () => {
    saved = [bondWith("cat")];
    openDialog();

    await openPicker();

    expect(screen.getByRole("button", { name: "Cún Con" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mèo Mập" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Chính Tôi" })).toBeNull();
  });

  it("chọn một người là lưu ngay và người đó vào danh sách", async () => {
    openDialog();
    await openPicker();

    fireEvent.click(screen.getByRole("button", { name: "Mèo Mập" }));

    expect(await screen.findByRole("button", { name: "Gỡ Mèo Mập" })).toBeTruthy();
    expect(api.addBond).toHaveBeenCalledWith("cat");
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Đã khai Nhất Tuyến Khiên với Mèo Mập.")
    );
  });

  it("gỡ một người là lưu ngay và người đó rời danh sách", async () => {
    saved = [bondWith("cat"), bondWith("dog")];
    openDialog();

    fireEvent.click(await screen.findByRole("button", { name: "Gỡ Mèo Mập" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Gỡ Mèo Mập" })).toBeNull()
    );
    expect(screen.getByRole("button", { name: "Gỡ Cún Con" })).toBeTruthy();
    expect(api.removeBond).toHaveBeenCalledWith("cat");
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Đã gỡ Nhất Tuyến Khiên với Mèo Mập.")
    );
  });

  it("đang lưu thì báo và khoá nút gỡ", async () => {
    saved = [bondWith("cat")];
    api.removeBond.mockReturnValue(new Promise(() => {}));
    openDialog();
    const remove = await screen.findByRole("button", { name: "Gỡ Mèo Mập" });

    fireEvent.click(remove);

    expect(await screen.findByText("Đang lưu...")).toBeTruthy();
    expect((remove as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByRole("button", { name: "Thành viên" }).matches(":disabled")
    ).toBe(true);
  });

  it("đang lưu thì không đóng được hộp thoại", async () => {
    api.addBond.mockReturnValue(new Promise(() => {}));
    openDialog();
    await openPicker();
    fireEvent.click(screen.getByRole("button", { name: "Cún Con" }));
    await screen.findByText("Đang lưu...");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("lưu lỗi thì hiện nguyên văn câu của API, không báo thành công", async () => {
    api.addBond.mockResolvedValue({
      ok: false,
      message: "Không tìm thấy thành viên.",
      statusCode: 404,
    });
    openDialog();
    await openPicker();

    fireEvent.click(screen.getByRole("button", { name: "Cún Con" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Không tìm thấy thành viên."
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("phiên hết hạn thì để recoverSession lo, không hiện lỗi riêng", async () => {
    recoverSession.mockReturnValue(true);
    api.addBond.mockResolvedValue({ ok: false, message: "hết hạn", statusCode: 401 });
    openDialog();
    await openPicker();

    fireEvent.click(screen.getByRole("button", { name: "Cún Con" }));

    await waitFor(() => expect(recoverSession).toHaveBeenCalled());
    expect(screen.queryByText("hết hạn")).toBeNull();
  });

  it("mở lại thì đọc lại, nên thấy Bond người kia vừa khai", async () => {
    openDialog();
    await screen.findByText(EMPTY);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    saved = [bondWith("dog")];
    fireEvent.click(screen.getByRole("button", { name: "Khai Nhất Tuyến Khiên" }));

    expect(await screen.findByRole("button", { name: "Gỡ Cún Con" })).toBeTruthy();
  });
});
