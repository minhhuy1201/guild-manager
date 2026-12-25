// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type { BattleSession } from "@guild/shared/schemas";

import type { RosterFilter } from "@/lib/roster-filter";
import type { AttendancePresenceFilter } from "../lib/presence-filter";

let sessions: BattleSession[] = [];

/** The two weeks the picker offers under test: the open one and the one before it. */
const WEEKS = [
  {
    weekStart: "2026-08-24T00:00:00.000Z",
    label: "24/08 - 29/08",
    isCurrent: true,
  },
  {
    weekStart: "2026-08-17T00:00:00.000Z",
    label: "17/08 - 22/08",
    isCurrent: false,
  },
];

vi.mock("../hooks/use-attendance", async () => {
  const { useAttendanceFilterStore } = await import(
    "../store/attendance-filter-store"
  );

  return {
    /** The real store wiring, with only the query behind it replaced. */
    useHistoryWeek: () => {
      const weekStart = useAttendanceFilterStore((s) => s.weekStart);
      const setWeekStart = useAttendanceFilterStore((s) => s.setWeekStart);
      const selected =
        WEEKS.find((week) => week.weekStart === weekStart) ?? null;

      return {
        options: WEEKS,
        selected,
        weekStart: selected?.isCurrent ? null : (selected?.weekStart ?? null),
        setWeekStart,
      };
    },
    /** The real store wiring, with only the query behind it replaced. */
    useSessionFilter: () => {
      const sessionId = useAttendanceFilterStore((s) => s.sessionId);
      const setSessionId = useAttendanceFilterStore((s) => s.setSessionId);

      return {
        sessions,
        selectedSession:
          sessions.find((session) => session.id === sessionId) ?? null,
        setSessionId,
      };
    },
  };
});

import { AttendanceHistoryFilters } from "../components/attendance-history-filters";
import { AttendanceHistoryScope } from "../components/attendance-history-scope";
import { useAttendanceFilterStore } from "../store/attendance-filter-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

/** A battle session with only the fields the picker reads. */
const SESSION: BattleSession = {
  id: "sess-1",
  label: "Trận thứ 3",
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
};

/** No filter at all — the shape both scopes start from. */
const EMPTY_FILTER: RosterFilter = { search: "", guildClasses: [] };

/** The empty state every test starts from. */
const EMPTY_STATE = {
  filters: { attendance: EMPTY_FILTER, history: EMPTY_FILTER },
  presence: "all" as AttendancePresenceFilter,
  sessionId: null as string | null,
  weekStart: null as string | null,
};

/** The "Xoá bộ lọc" button. */
function clearAll(): HTMLButtonElement {
  return screen.getByText("Xoá bộ lọc").closest("button") as HTMLButtonElement;
}

/** The store slice the History screen owns. */
function historyState() {
  const { filters, presence, sessionId, weekStart } =
    useAttendanceFilterStore.getState();

  return { filter: filters.history, presence, sessionId, weekStart };
}

afterEach(cleanup);

beforeEach(() => {
  sessions = [SESSION];
  useAttendanceFilterStore.setState(EMPTY_STATE);
});

describe("AttendanceHistoryScope - bộ lọc của cả trang", () => {
  // The week and match day pick the data for both the chart and the table, so they sit at the
  // top.
  it("chỉ có Tuần và Ngày đánh", () => {
    render(<AttendanceHistoryScope />);

    expect(screen.getByRole("group", { name: "Tuần" })).toBeTruthy();
    expect(screen.getByLabelText("Ngày đánh")).toBeTruthy();
    expect(screen.queryByLabelText("Tìm kiếm")).toBeNull();
    expect(screen.queryByLabelText("Trạng thái")).toBeNull();
  });

  it("hiện đủ các tuần làm nút, tuần đang xem có aria-current", () => {
    useAttendanceFilterStore.setState({ weekStart: WEEKS[1].weekStart });

    render(<AttendanceHistoryScope />);

    const current = screen.getByRole("button", {
      name: `Tuần này · ${WEEKS[0].label}`,
    });
    const past = screen.getByRole("button", { name: WEEKS[1].label });

    expect(current.getAttribute("aria-current")).toBeNull();
    expect(past.getAttribute("aria-current")).toBe("true");
  });

  it("tuần đang mở có nhãn Tuần này, tuần khác chỉ có khoảng ngày", () => {
    render(<AttendanceHistoryScope />);

    expect(
      screen.getByRole("button", { name: `Tuần này · ${WEEKS[0].label}` })
        .getAttribute("aria-current")
    ).toBe("true");
    expect(screen.getByRole("button", { name: WEEKS[1].label })).toBeTruthy();
  });

  it("bấm tuần cũ thì đổi tuần, bấm Tuần này thì về mặc định", async () => {
    render(<AttendanceHistoryScope />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: WEEKS[1].label }));
    });
    expect(historyState().weekStart).toBe(WEEKS[1].weekStart);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: `Tuần này · ${WEEKS[0].label}` })
      );
    });
    expect(historyState().weekStart).toBeNull();
  });

  it("không còn nút X Về tuần này", () => {
    useAttendanceFilterStore.setState({ weekStart: WEEKS[1].weekStart });

    render(<AttendanceHistoryScope />);

    expect(screen.queryByLabelText("Về tuần này")).toBeNull();
  });

  it("chưa lọc ngày đánh thì không có nút xoá riêng của nó", () => {
    render(<AttendanceHistoryScope />);

    expect(screen.queryByLabelText("Xoá lọc ngày đánh")).toBeNull();
  });

  it("bấm X của ngày đánh thì chỉ ngày đánh trở lại Tất cả", async () => {
    useAttendanceFilterStore.setState({
      presence: "absent",
      sessionId: SESSION.id,
    });

    render(<AttendanceHistoryScope />);
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Xoá lọc ngày đánh"));
    });

    expect(historyState().sessionId).toBeNull();
    expect(historyState().presence).toBe("absent");
  });

  it("ngày đánh đã bị xoá thì cũng không có X - trên màn hình nó đang là Tất cả", () => {
    useAttendanceFilterStore.setState({ sessionId: "sess-deleted" });

    render(<AttendanceHistoryScope />);

    expect(screen.queryByLabelText("Xoá lọc ngày đánh")).toBeNull();
  });
});

describe("AttendanceHistoryFilters - bộ lọc của bảng", () => {
  // The chart does not follow these three filters, so they belong with the table rather than above
  // the chart.
  it("có tìm kiếm, lưu phái và trạng thái, không có Tuần và Ngày đánh", () => {
    render(<AttendanceHistoryFilters />);

    expect(screen.getByLabelText("Tìm kiếm")).toBeTruthy();
    expect(screen.getByLabelText("Lưu phái")).toBeTruthy();
    expect(screen.getByLabelText("Trạng thái")).toBeTruthy();
    expect(screen.queryByLabelText("Tuần")).toBeNull();
    expect(screen.queryByLabelText("Ngày đánh")).toBeNull();
  });

  it("chưa lọc trạng thái thì không có nút xoá riêng của nó", () => {
    render(<AttendanceHistoryFilters />);

    expect(screen.queryByLabelText("Xoá lọc trạng thái")).toBeNull();
  });

  it("bấm X của trạng thái thì chỉ trạng thái trở lại Tất cả", async () => {
    useAttendanceFilterStore.setState({
      presence: "present",
      sessionId: SESSION.id,
    });

    render(<AttendanceHistoryFilters />);
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Xoá lọc trạng thái"));
    });

    expect(historyState().presence).toBe("all");
    expect(historyState().sessionId).toBe(SESSION.id);
  });
});

describe("AttendanceHistoryFilters - xoá bộ lọc", () => {
  it("chưa lọc gì thì nút bị khoá, không mời gọi bấm vào chỗ trống", () => {
    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(true);
  });

  it("nút vẫn hiện khi bị khoá, để thẻ lọc không đổi chiều cao lúc gõ chữ đầu", () => {
    render(<AttendanceHistoryFilters />);

    expect(clearAll()).not.toBeNull();
  });

  it("có từ khoá là nút mở khoá", () => {
    useAttendanceFilterStore.setState({
      filters: {
        ...EMPTY_STATE.filters,
        history: { search: "mèo", guildClasses: [] },
      },
    });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(false);
  });

  it("chọn lưu phái là nút mở khoá", () => {
    useAttendanceFilterStore.setState({
      filters: {
        ...EMPTY_STATE.filters,
        history: { search: "", guildClasses: [GuildClass.CUU_LINH] },
      },
    });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(false);
  });

  it("chọn trạng thái là nút mở khoá", () => {
    useAttendanceFilterStore.setState({ presence: "present" });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(false);
  });

  it("chọn tuần cũ là nút mở khoá", () => {
    useAttendanceFilterStore.setState({ weekStart: WEEKS[1].weekStart });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(false);
  });

  it("chọn lại tuần đang mở thì nút vẫn khoá - đó là mặc định", () => {
    useAttendanceFilterStore.setState({ weekStart: WEEKS[0].weekStart });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(true);
  });

  it("chọn ngày đánh là nút mở khoá", () => {
    useAttendanceFilterStore.setState({ sessionId: SESSION.id });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(false);
  });

  it("ngày đánh đã bị xoá thì nút vẫn khoá — trên màn hình nó đang là Tất cả", () => {
    useAttendanceFilterStore.setState({ sessionId: "sess-deleted" });

    render(<AttendanceHistoryFilters />);

    expect(clearAll().disabled).toBe(true);
  });

  it("một cú bấm xoá cả năm thứ cùng lúc, tuần về tuần đang mở", async () => {
    useAttendanceFilterStore.setState({
      filters: {
        ...EMPTY_STATE.filters,
        history: { search: "mèo", guildClasses: [GuildClass.CUU_LINH] },
      },
      presence: "absent",
      sessionId: SESSION.id,
      weekStart: WEEKS[1].weekStart,
    });

    render(<AttendanceHistoryFilters />);
    await act(async () => {
      fireEvent.click(clearAll());
    });

    expect(historyState()).toEqual({
      filter: { search: "", guildClasses: [] },
      presence: "all",
      sessionId: null,
      weekStart: null,
    });
  });

  it("xoá bộ lọc của Lịch sử không đụng tới bộ lọc của màn Điểm danh", async () => {
    useAttendanceFilterStore.setState({
      filters: {
        attendance: { search: "giữ nguyên", guildClasses: [GuildClass.TO_VAN] },
        history: { search: "mèo", guildClasses: [] },
      },
    });

    render(<AttendanceHistoryFilters />);
    await act(async () => {
      fireEvent.click(clearAll());
    });

    expect(useAttendanceFilterStore.getState().filters.attendance).toEqual({
      search: "giữ nguyên",
      guildClasses: [GuildClass.TO_VAN],
    });
  });
});
