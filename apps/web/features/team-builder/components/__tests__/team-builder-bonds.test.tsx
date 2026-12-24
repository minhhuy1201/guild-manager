// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";
import { buildSlotId } from "@guild/shared/lib";

import type { PoolCandidate } from "../../lib/pool";
import { useBondViewStore } from "../../store/bond-view-store";
import { TeamBuilderScreen } from "../team-builder-screen";

const { bondPairs, formationScreen } = vi.hoisted(() => ({
  bondPairs: { value: {} as Record<string, unknown>, enabled: false },
  formationScreen: { value: {} as Record<string, unknown> },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/bonds", () => ({
  useBondPairs: (enabled: boolean) => {
    bondPairs.enabled = enabled;
    return bondPairs.value;
  },
}));
vi.mock("../../hooks/use-formation-screen", () => ({
  useFormationScreen: () => formationScreen.value,
}));
vi.mock("../../hooks/use-formation-announce", () => ({
  useFormationAnnounce: () => ({ open: false, setOpen: vi.fn(), sending: false }),
}));
vi.mock("../../hooks/use-save-shortcut", () => ({ useSaveShortcut: vi.fn() }));
vi.mock("../../hooks/use-undo-shortcut", () => ({ useUndoShortcut: vi.fn() }));
vi.mock("@/components/shared/page-header", () => ({ PageHeader: () => null }));
vi.mock("../week-picker", () => ({ WeekPicker: () => null }));
vi.mock("../session-tabs", () => ({ SessionTabs: () => null }));
vi.mock("../match-tabs", () => ({ MatchTabs: () => null }));
vi.mock("../prefill-banner", () => ({ PrefillBanner: () => null }));
vi.mock("../guest-section", () => ({ GuestSection: () => null }));
vi.mock("../copy-formation-dialog", () => ({ CopyFormationDialog: () => null }));
vi.mock("../save-conflict-dialog", () => ({ SaveConflictDialog: () => null }));
vi.mock("../announce-formation-dialog", () => ({
  AnnounceFormationDialog: () => null,
}));

const HIDE = "Ẩn Nhất Tuyến Khiên";
const LIT = "Nhất Tuyến Khiên đang có tác dụng";
const QUIET = "Có Nhất Tuyến Khiên";
const ABSENT = "Đã báo nghỉ trận này";

/** An, Bình and Cường can be placed; Dũng is not coming to this day. */
const PEOPLE: PoolCandidate[] = [
  ["a", "An"],
  ["b", "Bình"],
  ["c", "Cường"],
  ["d", "Dũng"],
].map(([id, name]) => ({
  id,
  name,
  guildClass: GuildClass.CUU_LINH,
  isGuest: false,
}));

/** An and Bình share team 1; An also holds Bonds with Cường and Dũng. */
const PAIRS = [
  { characterIds: ["a", "b"] },
  { characterIds: ["a", "c"] },
  { characterIds: ["a", "d"] },
];

const TOGETHER = { [buildSlotId(1, 1)]: "a", [buildSlotId(1, 2)]: "b" };

/**
 * Build the screen hook's result.
 * @param options - What differs from an editable, saved day with An and Bình in team 1
 * @returns The fake formation screen
 */
function fakeScreen({
  assignment = TOGETHER as Record<string, string>,
  editable = true,
  dirty = false,
  absent = [] as string[],
} = {}) {
  return {
    week: { isError: false, isPending: false, weeks: [], weekStart: "2026-01-05", setWeek: vi.fn() },
    selection: {
      editable,
      sessions: [],
      activeSessionId: "s1",
      activeSession: {
        id: "s1",
        label: "Thứ 7",
        isGuildWar: true,
        locked: !editable,
        matchCount: 1,
        dateTime: "2026-01-10T12:00:00.000Z",
        opponent: null,
      },
      setActiveSession: vi.fn(),
    },
    draft: {
      dirty,
      saving: false,
      dirtySessionIds: new Set<string>(),
      changeCount: dirty ? 1 : 0,
      saveErrorMessage: null,
      slotCount: 60,
      matchCount: 1,
      activeMatchIndex: 0,
      matches: [{ assignment }],
      assignment,
      notes: {},
      handleSave: vi.fn(),
    },
    teamSettings: {
      dirty: false,
      saving: false,
      changeCount: 0,
      saveErrorMessage: null,
      names: { "1": "Rồng" },
      colors: {},
      icons: {},
      save: vi.fn(),
    },
    copy: { sourceLabel: "Thứ 6", canCopy: true, copy: vi.fn() },
    pool: {
      absentIds: new Set(absent),
      eligibleIds: new Set(["a", "b", "c"]),
      occupantsById: new Map(PEOPLE.map((person) => [person.id, person])),
      pool: PEOPLE.filter(
        (person) => person.id !== "d" && !Object.values(assignment).includes(person.id)
      ),
      classCounts: [],
      otherMatchIds: new Set<string>(),
      prefill: null,
    },
    dnd: { activeCharacter: null },
  };
}

/**
 * The card showing a member.
 * @param name - Member name
 * @returns The card element
 */
function cardOf(name: string): HTMLElement {
  return screen.getByText(name).closest<HTMLElement>('[data-slot="tooltip-trigger"]')!;
}

/**
 * The threads drawn anywhere on the page.
 * @returns One element per slot a thread passes
 */
function threads(): Element[] {
  return [...document.querySelectorAll("[data-bond-lane]")];
}

beforeEach(() => {
  bondPairs.value = { data: PAIRS, isError: false, error: null, refetch: vi.fn() };
  formationScreen.value = fakeScreen();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(document.documentElement, "requestFullscreen", {
    configurable: true,
    value: () => Promise.resolve(),
  });
});

afterEach(() => {
  cleanup();
  useBondViewStore.setState(useBondViewStore.getInitialState());
  vi.unstubAllGlobals();
});

describe("Xếp đội hình - dấu hiệu Bond", () => {
  it("thẻ có Bond mang icon, sáng khi người kia chung đội", () => {
    render(<TeamBuilderScreen />);

    expect(within(cardOf("An")).getByRole("img", { name: LIT })).toBeTruthy();
    expect(within(cardOf("Bình")).getByRole("img", { name: LIT })).toBeTruthy();
    expect(within(cardOf("Cường")).getByRole("img", { name: QUIET })).toBeTruthy();
    expect(cardOf("An").hasAttribute("data-bond-active")).toBe(true);
    expect(cardOf("Cường").hasAttribute("data-bond-active")).toBe(false);
    // One thread over the two slots of the pair.
    expect(threads()).toHaveLength(2);
  });

  it("tính theo đội hình đang hiện: đổi bản nháp hay đổi trận là dấu hiệu đổi theo", () => {
    const { rerender } = render(<TeamBuilderScreen />);

    formationScreen.value = fakeScreen({
      assignment: { [buildSlotId(1, 1)]: "a", [buildSlotId(2, 1)]: "b" },
      dirty: true,
    });
    rerender(<TeamBuilderScreen />);

    expect(within(cardOf("An")).getByRole("img", { name: QUIET })).toBeTruthy();
    expect(threads()).toHaveLength(0);
  });

  it("tooltip ghi từng người kia đang ở đâu", async () => {
    render(<TeamBuilderScreen />);

    fireEvent.focus(cardOf("An"));

    expect(await screen.findByText("Bình · Rồng")).toBeTruthy();
    expect(screen.getByText("Cường · chưa xếp")).toBeTruthy();
    expect(screen.getByText("Dũng · không tham gia ngày này")).toBeTruthy();
  });

  it("đội chưa đặt tên thì tooltip ghi số đội", async () => {
    formationScreen.value = fakeScreen({
      assignment: { [buildSlotId(3, 1)]: "b" },
    });
    render(<TeamBuilderScreen />);

    fireEvent.focus(cardOf("An"));

    expect(await screen.findByText("Bình · Đội 3")).toBeTruthy();
  });

  it("nút ẩn tắt mọi dấu hiệu và giữ nguyên khi vào Toàn màn hình", () => {
    render(<TeamBuilderScreen />);

    fireEvent.click(screen.getByRole("button", { name: HIDE }));

    expect(screen.queryByRole("img", { name: LIT })).toBeNull();
    expect(screen.queryByRole("img", { name: QUIET })).toBeNull();
    expect(threads()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: /Toàn màn hình/ }));

    const dialog = screen.getByRole("dialog");
    const toggle = within(dialog).getByRole("button", { name: HIDE });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(within(dialog).queryByRole("img", { name: LIT })).toBeNull();

    fireEvent.click(toggle);

    expect(within(dialog).getAllByRole("img", { name: LIT })).toHaveLength(2);
  });

  it("lựa chọn ẩn còn nguyên sau khi đổi ngày, đổi trận", () => {
    const { unmount } = render(<TeamBuilderScreen />);
    fireEvent.click(screen.getByRole("button", { name: HIDE }));
    unmount();

    render(<TeamBuilderScreen />);

    expect(
      screen.getByRole("button", { name: HIDE }).getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("ngày đã đánh thì không có dấu hiệu, không có nút và không tải Bond", () => {
    formationScreen.value = fakeScreen({ editable: false });

    render(<TeamBuilderScreen />);

    expect(bondPairs.enabled).toBe(false);
    expect(screen.queryByRole("img", { name: LIT })).toBeNull();
    expect(threads()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: HIDE })).toBeNull();
  });

  it("không tải được Bond thì báo lỗi, vẫn xếp và lưu được", () => {
    const refetch = vi.fn();
    bondPairs.value = {
      data: undefined,
      isError: true,
      error: new Error("Máy chủ đang bận."),
      refetch,
    };
    formationScreen.value = fakeScreen({ dirty: true });

    render(<TeamBuilderScreen />);

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Máy chủ đang bận.");
    fireEvent.click(within(alert).getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalled();
    expect(cardOf("An")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Lưu/ }).hasAttribute("disabled")
    ).toBe(false);
  });

  it("thẻ vừa có Bond vừa báo nghỉ vẫn đọc ra là đã báo nghỉ", () => {
    formationScreen.value = fakeScreen({ absent: ["a"] });

    render(<TeamBuilderScreen />);

    const card = cardOf("An");
    expect(within(card).getByText(ABSENT)).toBeTruthy();
    expect(card.className).toContain("border-destructive");
    // The lit edge and glow would sit right over the warning border.
    expect(card.hasAttribute("data-bond-active")).toBe(false);
  });

  it("rê vào một người thì sợi của nhóm đó đậm lên, nhóm khác mờ đi", () => {
    bondPairs.value = {
      data: [{ characterIds: ["a", "b"] }, { characterIds: ["c", "d"] }],
      isError: false,
    };
    formationScreen.value = fakeScreen({
      assignment: {
        ...TOGETHER,
        [buildSlotId(1, 3)]: "c",
        [buildSlotId(1, 4)]: "d",
      },
    });
    render(<TeamBuilderScreen />);
    const emphasis = () =>
      threads().map((thread) => thread.getAttribute("data-emphasis"));

    fireEvent.pointerEnter(cardOf("An"));
    expect(emphasis()).toEqual(["strong", "strong", "faded", "faded"]);

    fireEvent.pointerLeave(cardOf("An"));
    expect(emphasis()).toEqual(["normal", "normal", "normal", "normal"]);
  });
});
