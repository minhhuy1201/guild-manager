// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auditQuerySchema } from "@guild/shared/schemas";

import { AuditFilters } from "../components/audit-filters";

beforeEach(() => {
  // 01:00 on 01/11 in Vietnam, while this machine still reads 31/10.
  vi.stubEnv("TZ", "America/Los_Angeles");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-31T18:00:00.000Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Render the filter row around spies, with some of the query set. */
function renderFilters(patch: { from?: string; to?: string } = {}) {
  const onChange = vi.fn();
  const onClear = vi.fn();
  render(
    <AuditFilters
      value={{ ...auditQuerySchema.parse({}), ...patch }}
      onChange={onChange}
      onClear={onClear}
      isFiltered={Boolean(patch.from || patch.to)}
      guilds={[]}
    />
  );

  return { onChange, onClear };
}

/** The range button; its name is the label followed by the value, so a bare label does not match. */
const trigger = () => screen.getByRole("button", { name: /^Khoảng ngày .+/ });

/** A day of the open calendar, by its Vietnamese short date. */
function day(label: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(`[data-day="${label}"]`);
  if (!button) throw new Error(`Không thấy ngày ${label} trên lịch`);

  return button;
}

describe("Khoảng ngày của nhật ký", () => {
  it.each([
    ["Hôm nay", "2026-11-01"],
    ["7 ngày", "2026-10-26"],
    ["30 ngày", "2026-10-03"],
  ])("nút %s gửi đúng khoảng theo giờ Việt Nam", (name, from) => {
    const { onChange } = renderFilters();
    fireEvent.click(trigger());

    fireEvent.click(screen.getByRole("button", { name }));

    expect(onChange.mock.calls).toEqual([[{ from, to: "2026-11-01" }]]);
    expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("bấm hai ngày trên lịch cho đúng khoảng rồi đóng lịch", () => {
    const { onChange } = renderFilters({ from: "2026-10-01", to: "2026-10-02" });
    fireEvent.click(trigger());

    fireEvent.click(day("5/10/2026"));
    fireEvent.click(day("12/10/2026"));

    expect(onChange.mock.calls).toEqual([
      [{ from: "2026-10-05", to: "2026-10-05" }],
      [{ from: "2026-10-05", to: "2026-10-12" }],
    ]);
    expect(document.querySelector("[data-day]")).toBeNull();
  });

  it("bấm ngày trước ngày đầu thì bắt đầu lại, không ra khoảng ngược", () => {
    const { onChange } = renderFilters({ from: "2026-10-01", to: "2026-10-02" });
    fireEvent.click(trigger());

    fireEvent.click(day("12/10/2026"));
    fireEvent.click(day("5/10/2026"));

    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-10-05", to: "2026-10-05" });
    expect(day("5/10/2026")).toBeTruthy();
  });

  it("chọn được hôm nay theo giờ Việt Nam, không chọn được ngày mai", () => {
    renderFilters();
    fireEvent.click(trigger());

    expect(day("1/11/2026").disabled).toBe(false);
    expect(day("2/11/2026").disabled).toBe(true);
  });

  it.each([
    [{}, "Mọi ngày"],
    [{ from: "2026-10-05" }, "Từ 05/10/2026"],
    [{ to: "2026-10-12" }, "Đến 12/10/2026"],
    [{ from: "2026-10-05", to: "2026-10-05" }, "05/10/2026"],
    [{ from: "2026-10-05", to: "2026-10-12" }, "05/10/2026 - 12/10/2026"],
  ])("nút hiện chữ của %o", (patch, text) => {
    renderFilters(patch);

    expect(trigger().textContent).toBe(text);
  });

  it("nút X xoá riêng khoảng ngày và trả focus về nút", () => {
    const { onChange, onClear } = renderFilters({ from: "2026-10-05" });

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoảng ngày" }));

    expect(onChange.mock.calls).toEqual([[{ from: "", to: "" }]]);
    expect(onClear).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger());
  });

  it("chưa chọn ngày thì không có nút X", () => {
    renderFilters();

    expect(screen.queryByRole("button", { name: "Xoá khoảng ngày" })).toBeNull();
  });

  it("'Xoá bộ lọc' vẫn xoá hết", () => {
    const { onClear } = renderFilters({ from: "2026-10-05" });

    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));

    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
