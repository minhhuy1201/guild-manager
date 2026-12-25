// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass, GuildRole } from "@guild/shared/enums";
import type { GuildMember, OwnBond } from "@guild/shared/schemas";

const { api, toastSuccess, recoverSession, viewer } = vi.hoisted(() => ({
  api: { fetchMemberBonds: vi.fn(), saveMemberBonds: vi.fn() },
  toastSuccess: vi.fn(),
  recoverSession: vi.fn(),
  viewer: { role: "" },
}));

vi.mock("@/features/bonds/api/bonds-api", () => api);
vi.mock("@/hooks/use-session-recovery", () => ({
  useSessionRecovery: () => recoverSession,
}));
vi.mock("@/components/shared/toast", () => ({ toastSuccess }));
vi.mock("../hooks/use-members", () => ({
  useMembers: () => ({
    data: MEMBERS,
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/features/auth", () => ({
  useSession: () => ({ data: { discordId: "viewer", role: viewer.role } }),
}));
vi.mock("../components/member-form-dialog", () => ({
  MemberFormDialog: () => null,
}));
vi.mock("../components/delete-member-dialog", () => ({
  DeleteMemberDialog: () => null,
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { alt: string }) => <img alt={props.alt} />,
}));

import { MembersPanel } from "../components/members-panel";

const guildClass = GuildClass.CUU_LINH;

/** A member in the given role, the name doubling as the id. */
function memberNamed(name: string, role: GuildRole): GuildMember {
  return {
    id: name,
    name,
    guildClass,
    guildId: "giang-ho",
    role,
    discordId: null,
    discordUsername: null,
    lastLoginAt: null,
    capabilities: [],
    grantedCommands: [],
  };
}

const MEMBERS = [
  memberNamed("An", GuildRole.MEMBER),
  memberNamed("Bình", GuildRole.MANAGER),
  memberNamed("Cường", GuildRole.ADMIN),
  memberNamed("Dũng", GuildRole.MEMBER),
];
const EMPTY = "An chưa có Nhất Tuyến Khiên với ai.";
const TITLE = "Nhất Tuyến Khiên của An";

/** What the fake server holds for the member. */
let saved: OwnBond[] = [];
let client: QueryClient;

/** The Bond with one of the members above. */
function bondWith(name: string): OwnBond {
  return { characterId: name, name, guildClass };
}

/** Render the table. */
function renderPanel() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MembersPanel />
    </QueryClientProvider>
  );
}

/** Press the Bond button of An's row. */
function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: TITLE }));
}

/** Pick one member in the "Thêm người" picker, once the list has loaded. */
async function pick(name: string) {
  fireEvent.click(await screen.findByRole("button", { name: "Thêm người" }));
  fireEvent.click(screen.getByRole("button", { name }));
}

/** The list row holding this member. */
function rowOf(name: string) {
  return within(screen.getByRole("dialog"))
    .getByText(name)
    .closest("li") as HTMLElement;
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  viewer.role = GuildRole.MANAGER;
  saved = [];
  recoverSession.mockReturnValue(false);
  api.fetchMemberBonds.mockImplementation(async () => ({
    ok: true,
    data: saved,
  }));
  api.saveMemberBonds.mockImplementation(async () => ({ ok: true, data: [] }));
});
afterEach(cleanup);

describe("MembersPanel - khai hộ Nhất Tuyến Khiên", () => {
  it("nút chỉ hiện ở hàng có nút Sửa, đứng trước nút Sửa", () => {
    renderPanel();

    const bond = screen.getByRole("button", { name: TITLE });
    const edit = screen.getByRole("button", { name: "Sửa An" });
    expect(
      bond.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Nhất Tuyến Khiên của Bình" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Nhất Tuyến Khiên của Cường" })
    ).toBeNull();
  });

  it("đang tải thì chưa hiện ô chọn hay danh sách rỗng", () => {
    api.fetchMemberBonds.mockReturnValue(new Promise(() => {}));
    renderPanel();

    openDialog();

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thêm người" })).toBeNull();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it("tải lỗi thì hiện câu của API và nút thử lại", async () => {
    api.fetchMemberBonds.mockResolvedValueOnce({
      ok: false,
      message: "Máy chủ đang bận.",
      statusCode: 500,
    });
    renderPanel();
    openDialog();

    expect(await screen.findByText("Máy chủ đang bận.")).toBeTruthy();
    press("Thử lại");

    expect(await screen.findByText(EMPTY)).toBeTruthy();
    expect(api.fetchMemberBonds).toHaveBeenCalledWith("An");
  });

  it("ô chọn không có chính thành viên đó và người đã có trong danh sách", async () => {
    saved = [bondWith("Bình")];
    renderPanel();
    openDialog();
    await pick("Dũng");

    press("Thêm người");

    expect(screen.getByRole("button", { name: "Cường" })).toBeTruthy();
    for (const name of ["An", "Bình", "Dũng"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });

  it("đánh dấu sẽ thêm, sẽ gỡ và hoàn tác được cả hai", async () => {
    saved = [bondWith("Bình")];
    renderPanel();
    openDialog();

    await pick("Dũng");
    press("Gỡ Bình");

    expect(within(rowOf("Dũng")).getByText("sẽ thêm")).toBeTruthy();
    expect(within(rowOf("Bình")).getByText("sẽ gỡ")).toBeTruthy();

    press("Gỡ Dũng");
    press("Giữ lại Bình");

    expect(within(screen.getByRole("dialog")).queryByText("Dũng")).toBeNull();
    expect(screen.queryByText("sẽ gỡ")).toBeNull();
    expect(api.saveMemberBonds).not.toHaveBeenCalled();
  });

  it("lưu thì gửi đúng hai danh sách, báo thành công, đóng và làm mới Bond", async () => {
    saved = [bondWith("Bình")];
    renderPanel();
    client.setQueryData(["bonds", "own"], []);
    client.setQueryData(["bonds", "pairs"], []);
    openDialog();
    await pick("Dũng");
    press("Gỡ Bình");

    press("Lưu");

    await closed();
    expect(api.saveMemberBonds).toHaveBeenCalledWith("An", {
      add: ["Dũng"],
      remove: ["Bình"],
    });
    expect(toastSuccess).toHaveBeenCalledWith(
      "Đã lưu Nhất Tuyến Khiên của An."
    );
    expect(client.getQueryState(["bonds", "own"])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["bonds", "pairs"])?.isInvalidated).toBe(true);
  });

  it("lưu lỗi thì giữ hộp thoại, giữ lựa chọn và hiện nguyên văn lý do", async () => {
    api.saveMemberBonds.mockResolvedValue({
      ok: false,
      message: "Không tìm thấy thành viên.",
      statusCode: 404,
    });
    renderPanel();
    openDialog();
    await pick("Dũng");

    press("Lưu");

    expect(
      await screen.findByText("Không tìm thấy thành viên.")
    ).toBeTruthy();
    expect(within(rowOf("Dũng")).getByText("sẽ thêm")).toBeTruthy();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("đóng khi chưa lưu thì không gửi gì, mở lại thấy danh sách gốc", async () => {
    saved = [bondWith("Bình")];
    renderPanel();
    openDialog();
    await pick("Dũng");
    press("Gỡ Bình");

    press("Close");
    await closed();
    openDialog();

    expect(await screen.findByRole("button", { name: "Gỡ Bình" })).toBeTruthy();
    expect(within(screen.getByRole("dialog")).queryByText("Dũng")).toBeNull();
    expect(screen.queryByText("sẽ gỡ")).toBeNull();
    expect(api.saveMemberBonds).not.toHaveBeenCalled();
  });

  it("chưa đổi gì mà bấm Lưu thì chỉ đóng", async () => {
    renderPanel();
    openDialog();
    await screen.findByText(EMPTY);

    press("Lưu");

    await closed();
    expect(api.saveMemberBonds).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("bỏ lựa chọn thêm mà người khác đã lưu khi hộp thoại đang mở", async () => {
    renderPanel();
    openDialog();
    await pick("Dũng");

    saved = [bondWith("Dũng")];
    await client.invalidateQueries();

    await waitFor(() => expect(screen.queryByText("sẽ thêm")).toBeNull());
    press("Lưu");
    await closed();
    expect(api.saveMemberBonds).not.toHaveBeenCalled();
  });

  it("bỏ lựa chọn gỡ mà người khác đã gỡ khi hộp thoại đang mở", async () => {
    saved = [bondWith("Dũng")];
    renderPanel();
    openDialog();
    fireEvent.click(await screen.findByRole("button", { name: "Gỡ Dũng" }));

    saved = [];
    await client.invalidateQueries();

    await waitFor(() => expect(screen.queryByText("sẽ gỡ")).toBeNull());
    press("Lưu");
    await closed();
    expect(api.saveMemberBonds).not.toHaveBeenCalled();
  });
});
