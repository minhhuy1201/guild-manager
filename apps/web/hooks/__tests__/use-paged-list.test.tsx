// @vitest-environment jsdom
import { act, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageQuerySchema, povDaysQuerySchema } from "@guild/shared/schemas";

import { renderQueryHook } from "@/lib/__tests__/render-query-hook";

const { replace, navigation } = vi.hoisted(() => ({
  replace: vi.fn(),
  navigation: { search: "view=mine&page=3" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/list",
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import { usePagedList } from "../use-paged-list";

/**
 * Render the hook over a list of 45 rows.
 * @returns The renderHook result
 */
function renderList() {
  return renderQueryHook(() =>
    usePagedList({
      schema: pageQuerySchema,
      queryKey: (query) => ["list", query],
      fetchPage: (query) => Promise.resolve({ items: ["row"], total: 45, ...query }),
    })
  );
}

/**
 * Render the hook over the POV days query, which carries filters.
 * @returns The renderHook result
 */
function renderDays() {
  return renderQueryHook(() =>
    usePagedList({
      schema: povDaysQuerySchema,
      queryKey: (query) => ["days", query],
      fetchPage: (query) => Promise.resolve({ items: ["row"], total: 45, ...query }),
    })
  );
}

afterEach(() => {
  replace.mockReset();
  navigation.search = "view=mine&page=3";
});

describe("usePagedList", () => {
  it("hands the pagination bar the page from the address and the page count from the total", async () => {
    const { result } = renderList();

    await waitFor(() => expect(result.current.pagination.total).toBe(45));
    expect(result.current.pagination).toMatchObject({ page: 3, pageCount: 5, pageSize: 10 });
  });

  it("starts over from the first page when the page size changes", async () => {
    const { result } = renderList();
    await waitFor(() => expect(result.current.result.isSuccess).toBe(true));

    act(() => result.current.pagination.onPageSizeChange(20));

    expect(replace).toHaveBeenCalledWith("/list?view=mine&pageSize=20", { scroll: false });
  });

  it("writes a changed filter and goes back to the first page", async () => {
    navigation.search = "view=mine&page=3&pageSize=20";
    const { result } = renderDays();
    await waitFor(() => expect(result.current.result.isSuccess).toBe(true));

    act(() => result.current.setFilters({ kind: "gw" }));

    expect(replace).toHaveBeenCalledWith("/list?view=mine&pageSize=20&kind=gw", { scroll: false });
  });

  it("reports whether any filter is off its default, the page size not counting", async () => {
    navigation.search = "pageSize=20&page=2";
    const plain = renderDays();
    navigation.search = "hasPov=true";
    const filtered = renderDays();

    expect(plain.result.current.isFiltered).toBe(false);
    expect(filtered.result.current.isFiltered).toBe(true);
  });

  it("clears every filter in one write, keeping the size and parameters it does not own", async () => {
    navigation.search = "view=mine&page=2&pageSize=20&q=ron&kind=scrim&hasPov=true";
    const { result } = renderDays();
    await waitFor(() => expect(result.current.result.isSuccess).toBe(true));

    act(() => result.current.clearFilters());

    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/list?view=mine&pageSize=20", { scroll: false });
  });
});
