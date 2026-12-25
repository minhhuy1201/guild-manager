// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { QueryGroupState } from "@/lib/query-group";
import { QueryBoundary } from "../query-boundary";

afterEach(cleanup);

/**
 * Build a query group state with only the fields a case cares about.
 * @param overrides - Fields this case sets
 * @returns A full QueryGroupState
 */
function makeState(overrides: Partial<QueryGroupState> = {}): QueryGroupState {
  return {
    isPending: false,
    isError: false,
    errorMessage: "",
    refetch: vi.fn(),
    ...overrides,
  };
}

/**
 * Render the boundary with a marked skeleton and a marked child.
 * @param state - Query group state for this case
 * @returns The testing-library render result
 */
function renderBoundary(state: QueryGroupState, notFoundBack?: { href: string; label: string }) {
  return render(
    <QueryBoundary state={state} skeleton={<div>Đang tải</div>} notFoundBack={notFoundBack}>
      <div>Nội dung</div>
    </QueryBoundary>
  );
}

describe("QueryBoundary", () => {
  it("tải xong và không lỗi thì hiện nội dung", () => {
    renderBoundary(makeState());

    expect(screen.queryByText("Nội dung")).not.toBeNull();
  });

  it("đang tải thì hiện skeleton", () => {
    renderBoundary(makeState({ isPending: true }));

    expect(screen.queryByText("Đang tải")).not.toBeNull();
    expect(screen.queryByText("Nội dung")).toBeNull();
  });

  const BACK = { href: "/pov", label: "Về danh sách" };
  const FAILED = { isError: true, errorMessage: "Hỏng rồi." };

  it("404 có đường về thì hiện link đó, không có Thử lại", () => {
    renderBoundary(makeState({ ...FAILED, isNotFound: true }), BACK);

    expect(screen.getByRole("link", { name: "Về danh sách" }).getAttribute("href")).toBe("/pov");
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    expect(screen.queryByText("Hỏng rồi.")).not.toBeNull();
  });

  it.each([
    ["lỗi không phải 404", { isNotFound: false }, BACK],
    ["404 mà màn không có đường về", { isNotFound: true }, undefined],
  ])("%s thì vẫn có Thử lại", (_, found, back) => {
    renderBoundary(makeState({ ...FAILED, ...found }), back);

    expect(screen.queryByRole("button", { name: "Thử lại" })).not.toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("vừa lỗi vừa đang tải thì hiện lỗi, không hiện skeleton", () => {
    // This is exactly the shape of /xep-team when the week query fails: the formation query is
    // parked, so isPending never turns off. Swapping the order of the two branches in the component
    // means a skeleton stuck forever, and no screen catches that on its own.
    renderBoundary(
      makeState({ isPending: true, isError: true, errorMessage: "Hỏng rồi." })
    );

    expect(screen.queryByText("Hỏng rồi.")).not.toBeNull();
    expect(screen.queryByText("Đang tải")).toBeNull();
  });
});
