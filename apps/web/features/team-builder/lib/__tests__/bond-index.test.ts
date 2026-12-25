import { buildSlotId, SLOTS_PER_TEAM } from "@guild/shared/lib";
import type { BondPair } from "@guild/shared/schemas";
import { describe, expect, it } from "vitest";

import type { Assignment } from "../../types/formation";
import { buildBondIndex } from "../bond-index";

/**
 * Turn "a-b" strings into pairs.
 * @param pairs - Two ids joined by a dash
 * @returns The Bond pairs
 */
function bonds(...pairs: string[]): BondPair[] {
  return pairs.map((pair) => ({
    characterIds: pair.split("-") as [string, string],
  }));
}

/**
 * Seat members in teams, one array per team in slot order.
 * @param teams - Occupant ids per team, null for an empty slot
 * @returns The assignment
 */
function seat(...teams: (string | null)[][]): Assignment {
  return Object.fromEntries(
    teams.flatMap((members, team) =>
      members.map((id, position) => [buildSlotId(team + 1, position + 1), id])
    )
  );
}

/**
 * The thread lanes of team 1, one string per slot: `o` a knot, `|` passing through, `.` nothing.
 * @param index - The index under test
 * @param lane - Which lane to draw
 * @returns Six characters, top slot first
 */
function thread(index: ReturnType<typeof buildBondIndex>, lane: number) {
  return Array.from({ length: SLOTS_PER_TEAM }, (_, position) => {
    const mark = index
      .lanesOf(buildSlotId(1, position + 1))
      .find((candidate) => candidate.lane === lane);
    if (!mark) return ".";
    return mark.hasKnot ? "o" : "|";
  }).join("");
}

describe("buildBondIndex", () => {
  it("nối hai chiều: ai khai trước cũng như nhau", () => {
    const index = buildBondIndex(bonds("a-b"), {});

    expect(index.partnersOf("a")).toEqual(["b"]);
    expect(index.partnersOf("b")).toEqual(["a"]);
    expect(index.partnersOf("c")).toEqual([]);
  });

  it("hai cặp trong một đội là hai sợi riêng", () => {
    const index = buildBondIndex(
      bonds("a-c", "b-d"),
      seat(["a", "b", "c", "d", "e", "f"])
    );

    expect(index.activePartnersOf("a")).toEqual(["c"]);
    expect(thread(index, 0)).toBe("o|o...");
    expect(thread(index, 1)).toBe(".o|o..");
  });

  it("nhóm ba người nối nhau thành một sợi", () => {
    const index = buildBondIndex(
      bonds("a-c", "c-f"),
      seat(["a", "b", "c", "d", "e", "f"])
    );

    expect(thread(index, 0)).toBe("o|o||o");
    expect(thread(index, 1)).toBe("......");
  });

  it("ba nhóm trong một đội là ba sợi, xếp theo người đứng cao nhất", () => {
    const index = buildBondIndex(
      bonds("e-f", "c-d", "a-b"),
      seat(["a", "b", "c", "d", "e", "f"])
    );

    expect(thread(index, 0)).toBe("oo....");
    expect(thread(index, 1)).toBe("..oo..");
    expect(thread(index, 2)).toBe("....oo");
  });

  it("cặp khác đội thì không có sợi nào và không tính là đang có tác dụng", () => {
    const index = buildBondIndex(bonds("a-b"), seat(["a"], ["b"]));

    expect(index.partnersOf("a")).toEqual(["b"]);
    expect(index.activePartnersOf("a")).toEqual([]);
    expect(thread(index, 0)).toBe("......");
    expect(index.teamOf("b")).toBe(2);
  });

  it("người kia còn trong danh sách chưa xếp thì không có đội", () => {
    const index = buildBondIndex(bonds("a-b"), seat(["a"]));

    expect(index.activePartnersOf("a")).toEqual([]);
    expect(index.activePartnersOf("b")).toEqual([]);
    expect(index.teamOf("b")).toBeUndefined();
  });

  it("ô trống nằm giữa thì sợi đi qua, không có nút thắt", () => {
    const index = buildBondIndex(bonds("a-b"), seat(["a", null, "b"]));

    expect(thread(index, 0)).toBe("o|o...");
  });

  it("rê vào một người thì sợi của nhóm đó đậm, các sợi khác cùng đội mờ", () => {
    const index = buildBondIndex(
      bonds("a-b", "c-d", "g-h"),
      seat(["a", "b", "c", "d"], ["g", "h"])
    );
    const emphasisAt = (slotId: string) => index.lanesOf(slotId, "a")[0].emphasis;

    expect(emphasisAt(buildSlotId(1, 1))).toBe("strong");
    expect(emphasisAt(buildSlotId(1, 3))).toBe("faded");
    // Another team's threads are left alone.
    expect(emphasisAt(buildSlotId(2, 1))).toBe("normal");
  });
});
