import { describe, expect, it } from "vitest";

import { routeThread, type Box, type ThreadEnd } from "../bond-route";

/**
 * A card 100 wide and 20 tall.
 * @param left - Left edge
 * @param top - Top edge
 * @returns The box
 */
function card(left: number, top: number): Box {
  return { left, top, width: 100, height: 20 };
}

/** A card of a team whose own box starts 12px left of it. */
function inTeam(left: number, top: number, channel: number): ThreadEnd {
  return { box: card(left, top), teamLeft: left - 12, channel };
}

/** A card of the pool, with no team around it. */
function inPool(left: number, top: number): ThreadEnd {
  return { box: card(left, top), teamLeft: null, channel: top - 4 };
}

describe("routeThread", () => {
  it("cắm ở mép trái hai thẻ và chạy trong khe giữa các đội", () => {
    const route = routeThread(inTeam(112, 100, 80), inTeam(412, 200, 80), 0);

    expect(route.start).toEqual([112, 110]);
    expect(route.end).toEqual([412, 210]);
    // Down the column gap (x = 94 and 394) and across under the team headers (y = 80).
    expect(route.d).toContain("Q94 80 ");
    expect(route.d).toContain("Q394 80 ");
  });

  it("từ danh sách dưới lưới, đi ngang trong khe hàng của danh sách", () => {
    const route = routeThread(inPool(20, 500), inTeam(112, 100, 80), 600);

    expect(route.start).toEqual([20, 510]);
    expect(route.end).toEqual([112, 110]);
    expect(route.d).toContain("Q94 496 ");
  });

  it("danh sách nằm bên cạnh lưới thì băng qua ở khe của đội rồi mới đi xuống", () => {
    const route = routeThread(inTeam(112, 100, 80), inPool(700, 300), 600);

    // The seam right of the last team, at x = 606.
    expect(route.d).toContain("Q606 80 ");
    expect(route.d).toContain("Q606 296 ");
  });
});
