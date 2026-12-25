// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { Character, Leave } from "@guild/shared/schemas";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
const cancel = vi.fn();
const refetchLeaves = vi.fn();
const refetchCharacters = vi.fn();
let leavesResult: ReturnType<typeof loaded<Leave>>;
let charactersResult: ReturnType<typeof loaded<Character>>;
let activeGuildId = "giang-ho";

const CHARACTERS: Character[] = [
  { id: "char-1", name: "Mèo Mập", guildClass: GuildClass.CUU_LINH },
  { id: "char-2", name: "Cún Con", guildClass: GuildClass.CUU_LINH },
];
const LEAVES: Leave[] = [
  {
    id: "l1",
    characterId: "char-1",
    startDate: "2026-10-05",
    endDate: "2026-10-12",
    reason: "du lịch",
    createdByCharacterId: "char-2",
    createdAt: "2026-10-04T05:00:00.000Z",
  },
  {
    id: "l2",
    characterId: "char-2",
    startDate: "2026-10-08",
    endDate: "2026-10-09",
    reason: null,
    createdByCharacterId: null,
    createdAt: "2026-10-04T06:00:00.000Z",
  },
];

/** A resolved query, with the fields `combineQueries` reads. */
function loaded<TItem>(data: TItem[] | undefined, refetch: () => Promise<unknown> = vi.fn()) {
  return { data, isPending: false, isError: false, error: null as unknown, refetch };
}

/** A query whose first load failed for a reason carrying no message for a user. */
function failed(refetch: () => Promise<unknown>) {
  return { data: undefined, isPending: false, isError: true, error: new Error("offline"), refetch };
}

vi.mock("../hooks/use-leaves", () => ({
  useLeaves: () => leavesResult,
  useCancelLeave: () => ({ mutateAsync: cancel }),
}));
vi.mock("../hooks/use-attendance", () => ({
  useCharacters: () => charactersResult,
}));
vi.mock("@/hooks/use-session-recovery", () => ({
  useSessionRecovery: () => () => false,
}));
vi.mock("@/features/auth", async () => ({
  ...(await vi.importActual<typeof import("@/features/auth/lib/is-in-active-guild")>(
    "@/features/auth/lib/is-in-active-guild"
  )),
  useSession: () => ({
    data: {
      character: { id: "char-1" },
      homeGuild: { id: "giang-ho" },
      activeGuild: { id: activeGuildId },
    },
  }),
}));
vi.mock("@/components/shared/toast", () => ({ toastSuccess, toastError }));
vi.mock("../components/leave-dialog", () => ({
  LeaveDialog: (props: {
    open: boolean;
    canManageOthers: boolean;
    ownCharacterId: string | null;
  }) =>
    props.open ? (
      <div
        data-testid="leave-dialog"
        data-admin={String(props.canManageOthers)}
        data-own={props.ownCharacterId ?? ""}
      />
    ) : null,
}));

import { LeavePanel } from "../components/leave-panel";

beforeEach(() => {
  cancel.mockReset().mockResolvedValue({});
  toastSuccess.mockReset();
  refetchLeaves.mockReset().mockResolvedValue({});
  refetchCharacters.mockReset().mockResolvedValue({});
  leavesResult = loaded(LEAVES, refetchLeaves);
  charactersResult = loaded(CHARACTERS, refetchCharacters);
  activeGuildId = "giang-ho";
});
afterEach(cleanup);

describe("LeavePanel", () => {
  it("liệt kê tên thành viên, khoảng ngày và lý do", () => {
    render(<LeavePanel />);

    const row = screen.getByText("Mèo Mập").closest("tr") as HTMLElement;

    expect(within(row).getByText("05/10 - 12/10")).toBeTruthy();
    expect(within(row).getByText("du lịch")).toBeTruthy();
    expect(within(screen.getAllByRole("row")[2]).getByText("Cún Con")).toBeTruthy();
  });

  it("cột người khai: tên người khai, hoặc Admin khi không có nhân vật", () => {
    render(<LeavePanel />);

    const filedByOther = screen.getByText("Mèo Mập").closest("tr") as HTMLElement;
    const filedByRescue = screen.getAllByRole("row")[2];

    expect(within(filedByOther).getByText("Cún Con")).toBeTruthy();
    expect(within(filedByRescue).getByText("Admin")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Người khai" })).toBeTruthy();
  });

  it("bấm Huỷ chỉ mở hộp xác nhận nêu tên và khoảng ngày, chưa huỷ", () => {
    render(<LeavePanel />);
    const row = screen.getAllByRole("row")[2];

    fireEvent.click(within(row).getByRole("button", { name: "Huỷ" }));

    expect(screen.getByText("Huỷ lần nghỉ của Cún Con?")).toBeTruthy();
    expect(screen.getByText(/Lần nghỉ 08\/10 - 09\/10 sẽ bị huỷ/)).toBeTruthy();
    // Said plainly: an admin cancel also frees days that already closed.
    expect(screen.getByText(/đã khoá/)).toBeTruthy();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("xác nhận thì huỷ đúng lần nghỉ của dòng đó và báo thành công", async () => {
    render(<LeavePanel />);
    fireEvent.click(
      within(screen.getAllByRole("row")[2]).getByRole("button", { name: "Huỷ" })
    );

    fireEvent.click(screen.getByRole("button", { name: /Huỷ lần nghỉ/ }));

    await waitFor(() => expect(cancel).toHaveBeenCalledWith("l2"));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Đã huỷ lần nghỉ.")
    );
    await waitFor(() =>
      expect(screen.queryByText("Huỷ lần nghỉ của Cún Con?")).toBeNull()
    );
  });

  it("bỏ qua hộp xác nhận thì không huỷ gì", () => {
    render(<LeavePanel />);
    fireEvent.click(
      within(screen.getAllByRole("row")[2]).getByRole("button", { name: "Huỷ" })
    );

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));

    expect(cancel).not.toHaveBeenCalled();
  });

  it("hiện nguyên câu lỗi của server và giữ hộp xác nhận", async () => {
    cancel.mockRejectedValue(new Error("Lần nghỉ không còn tồn tại."));
    render(<LeavePanel />);
    fireEvent.click(
      within(screen.getAllByRole("row")[2]).getByRole("button", { name: "Huỷ" })
    );

    fireEvent.click(screen.getByRole("button", { name: /Huỷ lần nghỉ/ }));

    expect(await screen.findByText("Lần nghỉ không còn tồn tại.")).toBeTruthy();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("Khai hộ mở dialog ở chế độ admin", () => {
    render(<LeavePanel />);

    expect(screen.queryByTestId("leave-dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Khai hộ/ }));

    expect(screen.getByTestId("leave-dialog").dataset.admin).toBe("true");
    expect(screen.getByTestId("leave-dialog").dataset.own).toBe("char-1");
  });

  it("does not preselect the viewer in a Guild their character is not in", () => {
    activeGuildId = "lon-ton";
    render(<LeavePanel />);

    fireEvent.click(screen.getByRole("button", { name: /Khai hộ/ }));

    expect(screen.getByTestId("leave-dialog").dataset.own).toBe("");
  });

  it.each([
    ["danh sách nghỉ", () => (leavesResult = failed(refetchLeaves))],
    ["danh sách thành viên", () => (charactersResult = failed(refetchCharacters))],
  ])("tải %s lỗi thì báo lỗi và cho thử lại", (_name, breakQuery) => {
    breakQuery();
    render(<LeavePanel />);

    expect(screen.getByText("Không tải được danh sách nghỉ phép.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Khai hộ/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(refetchLeaves).toHaveBeenCalledOnce();
    expect(refetchCharacters).toHaveBeenCalledOnce();
  });

  it("chưa có ai nghỉ thì bảng hiện EmptyState", () => {
    leavesResult = loaded<Leave>([], refetchLeaves);
    render(<LeavePanel />);

    expect(screen.getByText("Chưa có ai khai nghỉ.").closest("td")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Khai hộ/ })).toBeTruthy();
  });
});
