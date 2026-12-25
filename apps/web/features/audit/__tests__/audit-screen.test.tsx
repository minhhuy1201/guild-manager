// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditResult, AuditSource, GuildRole } from "@guild/shared/enums";
import type { AuditEntryView } from "@guild/shared/schemas";

const { fetchAuditPage, replace, navigation, session } = vi.hoisted(() => ({
  fetchAuditPage: vi.fn(),
  replace: vi.fn(),
  navigation: { search: "" },
  session: { role: "ADMIN" as string },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/nhat-ky",
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
// The server action is the network edge; the hook and the components above it run for real.
vi.mock("../api/audit-api", () => ({ fetchAuditPage }));
vi.mock("@/features/auth", () => ({
  useSession: () => ({
    data: {
      role: session.role,
      guilds: [
        { id: "giang-ho", name: "Mèo Mập Giang Hồ", isLinked: true },
        { id: "lon-ton", name: "Lon Ton", isLinked: true },
      ],
    },
  }),
}));
vi.mock("@/components/shared/page-header", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
import { AuditScreen } from "../components/audit-screen";

/**
 * One audit entry.
 * @param overrides - Fields to change
 * @returns The entry
 */
function entry(overrides: Partial<AuditEntryView>): AuditEntryView {
  return {
    id: "e1",
    at: "2026-12-20T05:00:00.000Z",
    actorDiscordId: "111111111111111111",
    actorName: "Đương Gia A",
    actorRole: GuildRole.GUILD_LEADER,
    actorMemberId: "leader-a",
    guildId: "giang-ho",
    guildName: "Mèo Mập Giang Hồ",
    source: AuditSource.WEB,
    action: "PATCH /api/characters/:id",
    targetId: "meo-1",
    payload: { role: "MANAGER" },
    before: { role: "MEMBER" },
    after: { role: "MANAGER" },
    result: AuditResult.SUCCESS,
    ...overrides,
  };
}

/**
 * Render the screen over a stubbed page.
 * @param items - The rows of the page
 */
function renderScreen(items: AuditEntryView[]) {
  fetchAuditPage.mockResolvedValue({
    ok: true,
    data: { items, total: items.length, page: 1, pageSize: 10 },
  });
  const client = new QueryClient();

  render(
    <QueryClientProvider client={client}>
      <AuditScreen />
    </QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  navigation.search = "";
  session.role = "ADMIN";
});

describe("AuditScreen", () => {
  it("hiện người làm, bang, hành động và kết quả của từng dòng", async () => {
    renderScreen([
      entry({}),
      entry({ id: "e2", result: AuditResult.DENIED, actorName: "Quản lý B" }),
    ]);

    expect(await screen.findByText("Đương Gia A")).toBeTruthy();
    expect(screen.getAllByText("Sửa thành viên")).toHaveLength(2);
    expect(screen.getAllByText("PATCH /api/characters/:id")).toHaveLength(2);
    expect(screen.getByText("Thành công")).toBeTruthy();
    expect(screen.getByText("Bị từ chối")).toBeTruthy();
    expect(screen.queryByText("meo-1")).toBeNull();
  });

  it("route lạ chỉ hiện chuỗi gốc, một lần", async () => {
    renderScreen([entry({ action: "GET /api/audit" })]);

    expect(await screen.findAllByText("GET /api/audit")).toHaveLength(1);
  });

  it("các dòng cùng ngày chung một hàng tiêu đề trải hết bảng, cột Lúc chỉ còn giờ", async () => {
    renderScreen([entry({}), entry({ id: "e2", at: "2026-12-19T18:00:00.000Z" })]);

    const headings = await screen.findAllByText("20/12/2026");

    expect(headings).toHaveLength(1);
    expect(headings[0].getAttribute("colspan")).toBe("6");
    expect(screen.getByText("12:00")).toBeTruthy();
    expect(screen.getByText("01:00")).toBeTruthy();
  });

  it("mở chi tiết thấy dữ liệu gửi lên, trước và sau", async () => {
    renderScreen([entry({})]);

    fireEvent.click(await screen.findByRole("button", { name: "Chi tiết" }));

    expect(screen.getByText("Dữ liệu gửi lên")).toBeTruthy();
    expect(screen.getByText("Trước")).toBeTruthy();
    expect(screen.getByText("Sau")).toBeTruthy();
  });

  it("dòng khai hộ hiện tên Bond được thêm và bị gỡ", async () => {
    renderScreen([
      entry({ action: "PATCH /api/bonds/members/:id", before: ["An"], after: ["Bình"] }),
    ]);

    fireEvent.click(await screen.findByRole("button", { name: "Chi tiết" }));

    expect(screen.getByText("Thêm: Bình")).toBeTruthy();
    expect(screen.getByText("Gỡ: An")).toBeTruthy();
    expect(screen.queryByText("Trước")).toBeNull();
  });

  it("chi tiết của một lần sửa thành viên liệt kê mục đã đổi và mã đối tượng", async () => {
    const before = {
      name: "Mèo Một",
      guildClass: "TO_VAN",
      role: "MEMBER",
      capabilities: [],
      grantedCommands: [],
      discordId: null,
      guildId: "giang-ho",
    };
    renderScreen([entry({ before, after: { ...before, role: "MANAGER" } })]);

    fireEvent.click(await screen.findByRole("button", { name: "Chi tiết" }));

    expect(screen.getByText("Vai trò: Bang chúng, thành Quản lý")).toBeTruthy();
    expect(screen.getByText("Mã đối tượng: meo-1")).toBeTruthy();
    expect(screen.getByText("Dữ liệu gửi lên")).toBeTruthy();
    expect(screen.queryByText("Trước")).toBeNull();
  });

  it("dòng cấp liên đoàn ghi 'Cả liên đoàn'", async () => {
    renderScreen([entry({ guildId: null, guildName: null })]);

    expect(await screen.findByText("Cả liên đoàn")).toBeTruthy();
  });

  it("bộ lọc bang chỉ có với Admin", async () => {
    renderScreen([entry({})]);
    await screen.findByText("Đương Gia A");
    expect(screen.getByRole("combobox", { name: "Bang" })).toBeTruthy();

    cleanup();
    session.role = "GUILD_LEADER";
    renderScreen([entry({})]);
    await screen.findByText("Đương Gia A");

    expect(screen.queryByRole("combobox", { name: "Bang" })).toBeNull();
  });

  it("đọc bộ lọc từ địa chỉ và gửi cho API", async () => {
    navigation.search = "actor=Mèo&from=2026-12-01&guildId=lon-ton";
    renderScreen([entry({})]);

    await waitFor(() => expect(fetchAuditPage).toHaveBeenCalled());

    expect(fetchAuditPage.mock.calls[0][0]).toMatchObject({
      actor: "Mèo",
      from: "2026-12-01",
      guildId: "lon-ton",
      page: 1,
    });
  });

  it("danh sách rỗng nói rõ", async () => {
    renderScreen([]);

    expect(await screen.findByText("Nhật ký chưa có dòng nào.")).toBeTruthy();
  });
});
