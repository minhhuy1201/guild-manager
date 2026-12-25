// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import type {
  AttendanceRecord,
  BattleSession,
  Character,
} from "@guild/shared/schemas";

import { matchesRosterFilter } from "@/lib/roster-filter";
import { AttendanceFilters } from "../components/attendance-filters";
import { AttendanceGrid } from "../components/attendance-grid";
import { recordKey } from "../lib/record-key";
import { useAttendanceFilterStore } from "../store/attendance-filter-store";

const boardState = {
  isPending: false,
  isError: false,
  errorMessage: "",
  refetch: vi.fn(),
};
let sessions: BattleSession[] = [];
let roster: Character[] = [];
let records: Record<string, AttendanceRecord> = {};

vi.mock("../hooks/use-attendance-board", () => ({
  useAttendanceBoard: () => boardState,
}));
vi.mock("../hooks/use-deadline-refresh", () => ({
  useDeadlineRefresh: () => {},
}));
vi.mock("../hooks/use-attendance", () => ({
  useFilteredCharacters: () => {
    const filter = useAttendanceFilterStore((s) => s.filters.attendance);
    return roster.filter((character) => matchesRosterFilter(character, filter));
  },
  useCharacters: () => ({ data: roster }),
  useBattleSessions: () => ({ data: sessions }),
  useAttendanceRecords: () => ({ data: records }),
  useMarkAttendance: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  useAttendanceFilterStore.setState({
    filters: {
      attendance: { search: "", guildClasses: [] },
      history: { search: "", guildClasses: [] },
    },
    unansweredOnly: false,
    showFought: false,
  });
});

/**
 * The quick filter chip of the attendance screen.
 * @returns The chip button
 */
function chip(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Chưa điểm danh" }) as HTMLButtonElement;
}

describe("AttendanceFilters - chip Chưa điểm danh", () => {
  it("bấm chip thì bật lọc, bấm lần nữa thì tắt", () => {
    render(<AttendanceFilters scope="attendance" />);

    fireEvent.click(chip());
    expect(useAttendanceFilterStore.getState().unansweredOnly).toBe(true);
    expect(chip().getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(chip());
    expect(useAttendanceFilterStore.getState().unansweredOnly).toBe(false);
    expect(chip().getAttribute("aria-pressed")).toBe("false");
  });

  // This filter belongs to the attendance table; the history screen has its own status filter.
  it("màn Lịch sử không có chip", () => {
    render(<AttendanceFilters scope="history" />);

    expect(screen.queryByRole("button", { name: "Chưa điểm danh" })).toBeNull();
  });
});

/**
 * The toggle that brings the fought battles' columns back.
 * @returns The toggle button, or null when it is not on screen
 */
function foughtToggle(): HTMLButtonElement | null {
  return screen.queryByRole("button", {
    name: /^Đã đánh/,
  }) as HTMLButtonElement | null;
}

describe("AttendanceFilters - nút Đã đánh", () => {
  it("ghi số trận đang ẩn, bấm thì bật rồi tắt", () => {
    render(<AttendanceFilters scope="attendance" foughtCount={2} />);

    expect(foughtToggle()?.textContent).toContain("Đã đánh (2)");
    expect(foughtToggle()?.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(foughtToggle() as HTMLButtonElement);
    expect(useAttendanceFilterStore.getState().showFought).toBe(true);
    expect(foughtToggle()?.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(foughtToggle() as HTMLButtonElement);
    expect(useAttendanceFilterStore.getState().showFought).toBe(false);
  });

  it("chưa có trận nào đã đánh thì không có nút", () => {
    render(<AttendanceFilters scope="attendance" foughtCount={0} />);

    expect(foughtToggle()).toBeNull();
  });

  it("không truyền số trận thì không có nút", () => {
    render(<AttendanceFilters scope="attendance" />);

    expect(foughtToggle()).toBeNull();
  });

  it("màn Lịch sử không có nút", () => {
    render(<AttendanceFilters scope="history" foughtCount={2} />);

    expect(foughtToggle()).toBeNull();
  });

  // Hiding columns must not change who counts as unanswered.
  it("bật nút Đã đánh không đổi chip Chưa điểm danh", () => {
    useAttendanceFilterStore.setState({ unansweredOnly: true });
    render(<AttendanceFilters scope="attendance" foughtCount={2} />);

    fireEvent.click(foughtToggle() as HTMLButtonElement);

    expect(useAttendanceFilterStore.getState().unansweredOnly).toBe(true);
  });
});

/**
 * Build a battle session with only the fields the grid reads.
 * @param id - Session id
 * @param isAttendanceClosed - Whether the API has locked it
 * @returns A battle session
 */
function makeSession(id: string, isAttendanceClosed = false): BattleSession {
  return {
    id,
    label: `Trận ${id}`,
    dateTime: "2026-08-24T20:00:00.000Z",
    deadline: "2026-08-24T03:00:00.000Z",
    isAttendanceClosed,
    canReopenAttendance: false,
    isGuildWar: false,
    opponent: null,
    weekStart: "2026-08-24T00:00:00.000Z",
    attendanceCount: 0,
    matchCount: 2,
    formationMatchCount: 0,
  };
}

/**
 * Record a "Có" answer for one character on each of the given battles.
 * @param characterId - Who answered
 * @param sessionIds - Which battles
 * @returns The record map entries
 */
function answers(
  characterId: string,
  ...sessionIds: string[]
): Record<string, AttendanceRecord> {
  return Object.fromEntries(
    sessionIds.map((sessionId) => [
      recordKey(characterId, sessionId),
      {
        characterId,
        sessionId,
        isPresent: true,
        markedAt: "2026-08-24T10:00:00.000Z",
        reason: null,
        source: "answer",
      },
    ])
  );
}

/**
 * The "Chưa điểm danh" chip, with or without its count.
 * @returns The chip button
 */
function countedChip(): HTMLButtonElement {
  return screen.getByRole("button", {
    name: /^Chưa điểm danh/,
  }) as HTMLButtonElement;
}

describe("AttendanceGrid - số người trên chip Chưa điểm danh", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    boardState.isPending = false;
    boardState.isError = false;
    sessions = [makeSession("a"), makeSession("b"), makeSession("c", true)];
    roster = [
      { id: "1", name: "An", guildClass: GuildClass.CUU_LINH },
      { id: "2", name: "Anh", guildClass: GuildClass.THIET_Y },
      { id: "3", name: "Bình", guildClass: GuildClass.CUU_LINH },
    ];
    // An misses both open battles, Anh one, Bình only the locked one.
    records = { ...answers("2", "a"), ...answers("3", "a", "b") };
  });

  it("đếm người, không đếm ô, và bỏ qua trận đã khoá", () => {
    render(<AttendanceGrid canManageOthers={false} />);

    expect(countedChip().textContent).toBe("Chưa điểm danh (2)");
  });

  it("theo ô tìm tên và lưu phái, và bằng số dòng khi bật lọc", () => {
    const { container } = render(<AttendanceGrid canManageOthers={false} />);
    const rows = () => container.querySelectorAll("tbody tr").length;
    const filterBy = (search: string, guildClasses: GuildClass[]) =>
      act(() => {
        useAttendanceFilterStore
          .getState()
          .setFilter("attendance", { search, guildClasses });
      });

    filterBy("anh", []);
    expect(countedChip().textContent).toBe("Chưa điểm danh (1)");

    filterBy("", [GuildClass.CUU_LINH]);
    expect(countedChip().textContent).toBe("Chưa điểm danh (1)");

    filterBy("", []);
    expect(countedChip().textContent).toBe("Chưa điểm danh (2)");
    fireEvent.click(countedChip());
    expect(rows()).toBe(2);
    expect(countedChip().textContent).toBe("Chưa điểm danh (2)");
  });

  it("ô đang sửa dở không làm đổi số", () => {
    roster = [roster[1]];
    render(<AttendanceGrid canManageOthers />);

    fireEvent.click(screen.getByRole("button", { name: /^Anh, Trận b/ }));

    expect(countedChip().textContent).toBe("Chưa điểm danh (1)");
  });

  it("ai cũng trả lời rồi thì ghi (0)", () => {
    records = {
      ...answers("1", "a", "b"),
      ...answers("2", "a", "b"),
      ...answers("3", "a", "b"),
    };

    render(<AttendanceGrid canManageOthers={false} />);

    expect(countedChip().textContent).toBe("Chưa điểm danh (0)");
  });

  it("đang tải hoặc lỗi thì không ghi số", () => {
    boardState.isPending = true;
    const { rerender } = render(<AttendanceGrid canManageOthers={false} />);
    expect(countedChip().textContent).toBe("Chưa điểm danh");

    boardState.isPending = false;
    boardState.isError = true;
    rerender(<AttendanceGrid canManageOthers={false} />);
    expect(countedChip().textContent).toBe("Chưa điểm danh");
  });
});
