// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type {
  AttendanceRecord,
  BattleSession,
  Character,
} from "@guild/shared/schemas";

import { ApiError } from "@/lib/api-client";
import { recordKey } from "../lib/record-key";

const CHARACTER: Character = {
  id: "char-1",
  name: "Mèo Mập",
  guildClass: GuildClass.CUU_LINH,
};

/** The line under a reason that differs from the stored one: it says the text is not kept, and how to keep it. */
const UNSAVED_HINT = "Chưa lưu. Bấm Enter hoặc Lưu để lưu, Esc để huỷ.";

const boardState = {
  isPending: false,
  isError: false,
  errorMessage: "",
  refetch: vi.fn(),
};

const WEEK = {
  weekStart: "2026-08-24T00:00:00.000Z",
  weekEnd: "2026-08-30T00:00:00.000Z",
};

let character: Character | null = CHARACTER;
let activeGuildId = "giang-ho";
let isSessionPending = false;
let sessions: BattleSession[] = [];
let records: Record<string, AttendanceRecord> = {};
const markState = {
  mutateAsync: vi.fn(),
  isPending: false,
  variables: undefined as
    | { characterId: string; sessionId: string; isPresent: boolean }
    | undefined,
};

// `vi.mock` factories are hoisted above the file's own consts, so the spies have to be created in
// a hoisted block for the toast factory to close over them.
const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../hooks/use-attendance-board", () => ({
  useAttendanceBoard: () => boardState,
}));
vi.mock("../hooks/use-deadline-refresh", () => ({
  useDeadlineRefresh: () => {},
}));
vi.mock("../hooks/use-attendance", () => ({
  useCurrentWeek: () => ({ data: WEEK }),
  useBattleSessions: () => ({ data: sessions }),
  useAttendanceRecords: () => ({ data: records }),
  useMarkAttendance: () => markState,
}));
vi.mock("@/features/auth", async () => ({
  ...(await vi.importActual<typeof import("@/features/auth/lib/is-in-active-guild")>(
    "@/features/auth/lib/is-in-active-guild"
  )),
  useSession: () => ({
    data: isSessionPending
      ? undefined
      : {
          character,
          homeGuild: character && { id: "giang-ho" },
          activeGuild: { id: activeGuildId },
        },
    isPending: isSessionPending,
  }),
}));
vi.mock("@/components/shared/toast", () => ({ toastSuccess, toastError }));

import { MemberAttendanceCard } from "../components/member-attendance-card";

// The write protocol recovers an expired session by navigating, which needs a router; these suites
// render outside one.
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));


/**
 * Build a battle session with only the fields the card reads.
 * @param id - Session id, also used to build its label
 * @param overrides - Fields this test needs to differ
 * @returns A battle session shaped for the card
 */
function makeSession(
  id: string,
  overrides: Partial<BattleSession> = {}
): BattleSession {
  return {
    id,
    label: `Trận ${id}`,
    dateTime: "2026-08-24T20:00:00.000Z",
    deadline: "2026-08-24T03:00:00.000Z",
    isAttendanceClosed: false,
    canReopenAttendance: false,
    isGuildWar: false,
    opponent: null,
    weekStart: "2026-08-24T00:00:00.000Z",
    attendanceCount: 0,
    matchCount: 2,
    formationMatchCount: 0,
    ...overrides,
  };
}

/**
 * Record one answer for the character on a session.
 * @param sessionId - Session the answer belongs to
 * @param isPresent - The recorded answer
 * @returns The record map keyed the way the app keys it
 */
function makeRecords(
  sessionId: string,
  isPresent: boolean,
  reason: string | null = null
): Record<string, AttendanceRecord> {
  return {
    [recordKey(CHARACTER.id, sessionId)]: {
      characterId: CHARACTER.id,
      sessionId,
      isPresent,
      markedAt: "2026-08-24T10:00:00.000Z",
      reason,
      source: "answer",
    },
  };
}

/**
 * The tile holding a session, found through the heading that names it.
 * @param sessionId - Session whose tile is wanted
 * @returns The tile element
 */
function tileOf(sessionId: string): HTMLElement {
  const label = screen.getByText(`Trận ${sessionId}`);

  return label.closest('[data-slot="day-tile"]') as HTMLElement;
}

/**
 * The answer button of a tile.
 * @param sessionId - Session whose tile holds the button
 * @param answer - Visible text of the button
 * @returns The button element
 */
function answerButton(sessionId: string, answer: "Có" | "Không"): HTMLElement {
  const buttons = [...tileOf(sessionId).querySelectorAll("button")];

  return buttons.find((button) => button.textContent === answer) as HTMLElement;
}

afterEach(cleanup);

describe("MemberAttendanceCard", () => {
  beforeEach(() => {
    character = CHARACTER;
    activeGuildId = "giang-ho";
    isSessionPending = false;
    sessions = [makeSession("sess-1")];
    records = {};
    boardState.isPending = false;
    boardState.isError = false;
    markState.mutateAsync = vi.fn().mockResolvedValue(undefined);
    markState.isPending = false;
    markState.variables = undefined;
    toastSuccess.mockClear();
    toastError.mockClear();
  });

  it("is hidden in a Guild the viewer's character is not in", () => {
    activeGuildId = "lon-ton";

    const { container } = render(<MemberAttendanceCard />);

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing until the session says which Guild the character is in", () => {
    isSessionPending = true;

    const { container } = render(<MemberAttendanceCard />);

    expect(container.firstChild).toBeNull();
  });

  // This card now carries the week schedule too, so an account with no character must still see
  // the schedule.
  it("tài khoản chưa gắn nhân vật vẫn thấy lịch tuần, chỉ đọc, kèm lời nhắn", () => {
    character = null;

    render(<MemberAttendanceCard />);

    expect(
      screen.getByText(
        "Tài khoản chưa được gán nhân vật, liên hệ ADMIN."
      )
    ).toBeTruthy();
    expect(screen.getByText("Trận sess-1")).toBeTruthy();
    expect(tileOf("sess-1").querySelectorAll("button")).toHaveLength(0);
  });

  it("tiêu đề là tuần này của bạn, kèm tên nhân vật và khoảng tuần", () => {
    render(<MemberAttendanceCard />);

    expect(screen.getByText("Tuần này của bạn")).toBeTruthy();
    expect(document.body.textContent).toContain("Mèo Mập");
    expect(document.body.textContent).toContain("24/08/2026");
    expect(document.body.textContent).toContain("30/08/2026");
  });

  it("nói còn bao nhiêu trận chưa điểm danh", () => {
    sessions = [
      makeSession("sess-1"),
      makeSession("sess-2"),
      makeSession("sess-3", { isAttendanceClosed: true }),
    ];

    render(<MemberAttendanceCard />);

    expect(document.body.textContent).toContain("Bạn còn 2 trận chưa điểm danh");
  });

  it("nhiều trận trong tuần: mỗi trận một ô", () => {
    sessions = ["sess-1", "sess-2", "sess-3", "sess-4"].map((id) =>
      makeSession(id)
    );

    render(<MemberAttendanceCard />);

    expect(document.querySelectorAll('[data-slot="day-tile"]')).toHaveLength(4);
    for (const id of sessions.map((session) => session.id)) {
      expect(tileOf(id).querySelectorAll("button")).toHaveLength(2);
    }
  });

  it("trả lời đủ thì nói đã điểm danh đủ tuần này", () => {
    records = makeRecords("sess-1", true);

    render(<MemberAttendanceCard />);

    expect(document.body.textContent).toContain("Bạn đã điểm danh đủ tuần này");
  });

  it("mỗi ô ngày có hạn chót và trạng thái còn hạn", () => {
    render(<MemberAttendanceCard />);

    expect(tileOf("sess-1").textContent).toContain("Hạn chót:");
    expect(tileOf("sess-1").textContent).toContain("Còn hạn");
  });

  it("tuần chưa có trận nào thì báo rỗng", () => {
    sessions = [];

    render(<MemberAttendanceCard />);

    expect(screen.getByText("Tuần này của bạn")).toBeTruthy();
    expect(screen.getByText("Tuần này chưa có trận nào.")).toBeTruthy();
  });

  it("ngày chưa trả lời viền vàng hổ phách — chưa phải thành công cũng chưa phải từ chối", () => {
    render(<MemberAttendanceCard />);

    expect(tileOf("sess-1").className).toContain("border-pending");
    expect(tileOf("sess-1").className).toContain("bg-pending/5");
  });

  it('ngày đã trả lời "Có" chuyển sang tông success', () => {
    records = makeRecords("sess-1", true);

    render(<MemberAttendanceCard />);

    expect(tileOf("sess-1").className).toContain("border-success");
    expect(tileOf("sess-1").className).not.toContain("pending");
  });

  it('ngày đã trả lời "Không" là một câu trả lời thật, không còn là ngày chờ', () => {
    records = makeRecords("sess-1", false);

    render(<MemberAttendanceCard />);

    expect(tileOf("sess-1").className).toContain("border-destructive");
    expect(tileOf("sess-1").className).not.toContain("pending");
  });

  it("câu trả lời đang giữ được đánh dấu aria-pressed", () => {
    records = makeRecords("sess-1", true);

    render(<MemberAttendanceCard />);

    expect(answerButton("sess-1", "Có").getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(answerButton("sess-1", "Không").getAttribute("aria-pressed")).toBe(
      "false"
    );
  });

  it("quá hạn thì ô ngày chỉ còn chữ Đã khoá, không còn nút nào", () => {
    sessions = [makeSession("sess-1", { isAttendanceClosed: true })];

    render(<MemberAttendanceCard />);

    expect(screen.getByText("Đã khoá")).toBeTruthy();
    expect(tileOf("sess-1").querySelectorAll("button")).toHaveLength(0);
  });

  it("bấm Có ghi đúng nhân vật, đúng trận, đúng câu trả lời", async () => {
    render(<MemberAttendanceCard />);

    await act(async () => {
      fireEvent.click(answerButton("sess-1", "Có"));
    });

    expect(markState.mutateAsync).toHaveBeenCalledWith({
      characterId: "char-1",
      sessionId: "sess-1",
      isPresent: true,
    });
  });

  it("access token hết hạn qua đêm thì làm mới phiên, không chỉ báo lỗi", async () => {
    // A tab left open since the previous evening: access lives a day, refresh lives seven. A Server
    // Action reads the cookies and calls the API directly with no refresh step, so pressing again
    // gives the same 401 - which reads as "the app is broken".
    markState.mutateAsync.mockRejectedValueOnce(
      new ApiError("Bạn cần đăng nhập.", 401)
    );

    render(<MemberAttendanceCard />);
    await act(async () => {
      fireEvent.click(answerButton("sess-1", "Có"));
    });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError.mock.calls[0][0]).toContain("Bấm lại");
  });

  it("ghi xong thì báo thành công bằng toast, kèm câu trả lời và tên trận", async () => {
    render(<MemberAttendanceCard />);

    await act(async () => {
      fireEvent.click(answerButton("sess-1", "Không"));
    });

    expect(toastSuccess).toHaveBeenCalledWith(
      'Đã điểm danh "Không" cho Trận sess-1.'
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it("API trả lỗi thì toast nói đúng câu của API", async () => {
    markState.mutateAsync = vi
      .fn()
      .mockRejectedValue(new ApiError("Đã quá hạn điểm danh.", 400));

    render(<MemberAttendanceCard />);

    await act(async () => {
      fireEvent.click(answerButton("sess-1", "Có"));
    });

    expect(toastError).toHaveBeenCalledWith("Đã quá hạn điểm danh.");
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("lỗi không phải từ API thì toast dùng câu dự phòng, không lộ lỗi kỹ thuật", async () => {
    markState.mutateAsync = vi.fn().mockRejectedValue(new TypeError("fetch failed"));

    render(<MemberAttendanceCard />);

    await act(async () => {
      fireEvent.click(answerButton("sess-1", "Có"));
    });

    expect(toastError).toHaveBeenCalledWith(
      "Không điểm danh được, thử lại giúp mình."
    );
  });

  it("đang ghi thì spinner chỉ nằm trên đúng nút vừa bấm", () => {
    sessions = [makeSession("sess-1"), makeSession("sess-2")];
    markState.isPending = true;
    markState.variables = {
      characterId: CHARACTER.id,
      sessionId: "sess-1",
      isPresent: true,
    };

    render(<MemberAttendanceCard />);

    expect(
      answerButton("sess-1", "Có").querySelector(".animate-spin")
    ).not.toBeNull();
    expect(
      answerButton("sess-1", "Không").querySelector(".animate-spin")
    ).toBeNull();
    expect(
      answerButton("sess-2", "Có").querySelector(".animate-spin")
    ).toBeNull();
  });

  it("đang ghi thì mọi nút của mọi ngày đều khoá, tránh spinner nhảy sang nút khác", () => {
    sessions = [makeSession("sess-1"), makeSession("sess-2")];
    markState.isPending = true;
    markState.variables = {
      characterId: CHARACTER.id,
      sessionId: "sess-1",
      isPresent: true,
    };

    render(<MemberAttendanceCard />);

    for (const sessionId of ["sess-1", "sess-2"]) {
      for (const answer of ["Có", "Không"] as const) {
        expect(answerButton(sessionId, answer)).toHaveProperty(
          "disabled",
          true
        );
      }
    }
  });

  it("đang tải thì chỉ có khung xương, chưa có ngày nào", () => {
    boardState.isPending = true;

    render(<MemberAttendanceCard />);

    expect(screen.queryByText("Trận sess-1")).toBeNull();
  });

  it('hiện ô lý do khi câu trả lời đã lưu là "Không"', () => {
    records = makeRecords("sess-1", false, "Bận đi công tác");

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng") as HTMLInputElement;
    expect(input.value).toBe("Bận đi công tác");
    expect(input.maxLength).toBe(255);
  });

  // A phone has no hover, so how to save has to be in visible text, not in a tooltip or a title.
  it("ô lý do có placeholder ngắn, không dựa vào tooltip hay title", () => {
    records = makeRecords("sess-1", false);

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng") as HTMLInputElement;
    expect(input.placeholder).toBe("Lý do vắng");
    expect(input.getAttribute("title")).toBeNull();
  });

  it('không hiện ô lý do khi câu trả lời là "Có"', () => {
    records = makeRecords("sess-1", true);

    render(<MemberAttendanceCard />);

    expect(screen.queryByLabelText("Lý do vắng")).toBeNull();
  });

  it("Enter gửi lý do kèm câu trả lời Không", async () => {
    records = makeRecords("sess-1", false);

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng");
    fireEvent.change(input, { target: { value: "  Ốm  " } });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });

    expect(markState.mutateAsync).toHaveBeenCalledWith({
      characterId: "char-1",
      sessionId: "sess-1",
      isPresent: false,
      reason: "Ốm",
    });
    expect(toastSuccess).toHaveBeenCalled();
  });

  it("Escape trả ô về giá trị đã lưu và không gửi gì", () => {
    records = makeRecords("sess-1", false, "Bận đi công tác");

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "gõ nhầm" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(input.value).toBe("Bận đi công tác");
    expect(markState.mutateAsync).not.toHaveBeenCalled();
  });

  it("Enter khi lý do chưa đổi thì không gửi gì", async () => {
    records = makeRecords("sess-1", false, "Bận đi công tác");

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng");
    fireEvent.change(input, { target: { value: " Bận đi công tác " } });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });

    expect(markState.mutateAsync).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("lưu lỗi thì giữ nguyên chữ đang gõ để không phải gõ lại", async () => {
    records = makeRecords("sess-1", false);
    markState.mutateAsync = vi
      .fn()
      .mockRejectedValue(new ApiError("Đã quá hạn điểm danh ngày này.", 409));

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Ốm" } });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });

    expect(toastError).toHaveBeenCalledWith("Đã quá hạn điểm danh ngày này.");
    expect(input.value).toBe("Ốm");
  });

  // Clicking outside is accidental: do not save, but do not let the user believe it saved either.
  // The unsaved line says how to save, because a hint inside a tooltip never reaches a finger.
  it("gõ lý do rồi click ra ngoài thì chữ vẫn còn, kèm nút Lưu và dòng chưa lưu nói cách lưu", () => {
    records = makeRecords("sess-1", false);

    render(<MemberAttendanceCard />);

    const input = screen.getByLabelText("Lý do vắng") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Ốm" } });
    fireEvent.blur(input);

    expect(input.value).toBe("Ốm");
    expect(screen.getByText(UNSAVED_HINT)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lưu lý do" })).toBeTruthy();
    expect(markState.mutateAsync).not.toHaveBeenCalled();
  });

  it("bấm Lưu gửi lý do kèm câu trả lời Không", async () => {
    records = makeRecords("sess-1", false);

    render(<MemberAttendanceCard />);

    fireEvent.change(screen.getByLabelText("Lý do vắng"), {
      target: { value: "Ốm" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Lưu lý do" }));
    });

    expect(markState.mutateAsync).toHaveBeenCalledWith({
      characterId: "char-1",
      sessionId: "sess-1",
      isPresent: false,
      reason: "Ốm",
    });
  });

  it("lưu xong thì nút Lưu và chữ chưa lưu biến mất", () => {
    records = makeRecords("sess-1", false);
    const { rerender } = render(<MemberAttendanceCard />);
    fireEvent.change(screen.getByLabelText("Lý do vắng"), {
      target: { value: "Ốm" },
    });

    records = makeRecords("sess-1", false, "Ốm");
    rerender(<MemberAttendanceCard />);

    expect(screen.queryByText(UNSAVED_HINT)).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu lý do" })).toBeNull();
  });

  it("chưa sửa gì thì không có nút Lưu", () => {
    records = makeRecords("sess-1", false, "Bận đi công tác");

    render(<MemberAttendanceCard />);

    expect(screen.queryByRole("button", { name: "Lưu lý do" })).toBeNull();
  });

  it("ngày đã khoá thì chỉ hiện lý do dạng chữ, không có ô nhập", () => {
    sessions = [makeSession("sess-1", { isAttendanceClosed: true })];
    records = makeRecords("sess-1", false, "Bận đi công tác");

    render(<MemberAttendanceCard />);

    expect(screen.queryByLabelText("Lý do vắng")).toBeNull();
    expect(screen.getByText("Lý do: Bận đi công tác")).toBeTruthy();
  });

  it("ngày đã khoá vẫn nói bằng chữ bạn đã chọn gì, không chỉ bằng màu viền", () => {
    sessions = [makeSession("sess-1", { isAttendanceClosed: true })];
    records = makeRecords("sess-1", true);

    render(<MemberAttendanceCard />);

    expect(screen.getByText("Bạn đã chọn Có")).toBeTruthy();
  });

  it("ngày đã khoá mà chưa trả lời thì nói chưa trả lời và đã khoá", () => {
    sessions = [makeSession("sess-1", { isAttendanceClosed: true })];
    records = {};

    render(<MemberAttendanceCard />);

    expect(screen.getByText("Chưa trả lời - đã khoá")).toBeTruthy();
  });
});

describe("MemberAttendanceCard - trận đã đánh", () => {
  // Wednesday noon: Monday's and Tuesday's battles are over, Thursday's is still to come.
  const NOW = new Date("2026-08-26T12:00:00.000Z");
  const FOUGHT_BAR = "Đã đánh · 2 trận";

  /**
   * The bar that folds the fought battles.
   * @returns The bar button, or null when there is none
   */
  function foughtBar(): HTMLElement | null {
    return (
      screen
        .queryAllByRole("button")
        .find((button) => button.textContent?.includes("Đã đánh ·")) ?? null
    );
  }

  /**
   * Build a battle that is over: its time passed, so attendance is locked too.
   * @param id - Session id
   * @param dateTime - Battle time (ISO)
   * @returns The session
   */
  function fought(id: string, dateTime: string): BattleSession {
    return makeSession(id, { dateTime, isAttendanceClosed: true });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    character = CHARACTER;
    records = {};
    boardState.isPending = false;
    boardState.isError = false;
    markState.isPending = false;
    markState.variables = undefined;
    sessions = [
      fought("mon", "2026-08-24T20:00:00.000Z"),
      fought("tue", "2026-08-25T20:00:00.000Z"),
      makeSession("thu", { dateTime: "2026-08-27T20:00:00.000Z" }),
    ];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("trận đã đánh nằm sau thanh thu gọn, chỉ còn tile sắp tới", () => {
    render(<MemberAttendanceCard />);

    expect(screen.getByText("Trận thu")).toBeTruthy();
    expect(screen.queryByText("Trận mon")).toBeNull();
    expect(screen.queryByText("Trận tue")).toBeNull();
    expect(foughtBar()?.textContent).toContain(FOUGHT_BAR);
  });

  it("thanh ghi câu trả lời của mình cho từng trận đã đánh", () => {
    records = {
      ...makeRecords("mon", true),
      ...makeRecords("tue", false),
    };

    render(<MemberAttendanceCard />);

    const bar = foughtBar() as HTMLElement;
    expect(bar.textContent).toContain("Có");
    expect(bar.textContent).toContain("Không");
  });

  it("trận đã đánh mà chưa trả lời thì thanh ghi chưa điểm danh", () => {
    render(<MemberAttendanceCard />);

    expect(foughtBar()?.textContent).toContain("Chưa điểm danh");
  });

  it("bấm thanh thì hiện tile đã đánh kèm lý do đã ghi, bấm lại thì thu", () => {
    records = makeRecords("mon", false, "Bận đi công tác");

    render(<MemberAttendanceCard />);
    const bar = foughtBar() as HTMLElement;
    expect(bar.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(bar);

    expect(bar.getAttribute("aria-expanded")).toBe("true");
    expect(tileOf("mon").textContent).toContain("Đã đánh");
    expect(tileOf("mon").textContent).toContain("Lý do: Bận đi công tác");
    expect(screen.getByText("Trận tue")).toBeTruthy();

    fireEvent.click(bar);

    expect(bar.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Trận mon")).toBeNull();
  });

  it("chưa có trận nào đã đánh thì không có thanh", () => {
    vi.setSystemTime(new Date("2026-08-23T12:00:00.000Z"));

    render(<MemberAttendanceCard />);

    expect(foughtBar()).toBeNull();
    expect(document.querySelectorAll('[data-slot="day-tile"]')).toHaveLength(3);
  });

  // Folding everything would leave the card empty after the week's last battle.
  it("tất cả đã đánh thì hiện hết như cũ, không có thanh", () => {
    vi.setSystemTime(new Date("2026-08-28T12:00:00.000Z"));

    render(<MemberAttendanceCard />);

    expect(foughtBar()).toBeNull();
    expect(document.querySelectorAll('[data-slot="day-tile"]')).toHaveLength(3);
  });

  // Locked means attendance can no longer be answered, not that the battle was played.
  it("trận đã khoá nhưng chưa tới giờ đánh vẫn là tile sắp tới", () => {
    sessions = [
      fought("mon", "2026-08-24T20:00:00.000Z"),
      makeSession("thu", {
        dateTime: "2026-08-27T20:00:00.000Z",
        isAttendanceClosed: true,
      }),
    ];

    render(<MemberAttendanceCard />);

    expect(screen.getByText("Trận thu")).toBeTruthy();
    expect(foughtBar()?.textContent).toContain("Đã đánh · 1 trận");
  });

  it("tới giờ đánh khi trang đang mở thì trận tự chuyển vào thanh", () => {
    sessions = [
      fought("mon", "2026-08-24T20:00:00.000Z"),
      makeSession("thu", { dateTime: "2026-08-27T20:00:00.000Z" }),
      makeSession("fri", { dateTime: "2026-08-28T20:00:00.000Z" }),
    ];

    render(<MemberAttendanceCard />);
    expect(screen.getByText("Trận thu")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(
        new Date("2026-08-27T20:00:01.000Z").getTime() - NOW.getTime()
      );
    });

    expect(screen.queryByText("Trận thu")).toBeNull();
    expect(screen.getByText("Trận fri")).toBeTruthy();
    expect(foughtBar()?.textContent).toContain("Đã đánh · 2 trận");
  });

  it("tài khoản chưa gắn nhân vật cũng được thu gọn, thanh không kèm câu trả lời", () => {
    character = null;

    render(<MemberAttendanceCard />);

    const bar = foughtBar() as HTMLElement;
    expect(bar.textContent).toContain(FOUGHT_BAR);
    expect(bar.textContent).not.toContain("Chưa điểm danh");
    expect(screen.queryByText("Trận mon")).toBeNull();
  });
});
