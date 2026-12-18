// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Trash2 } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RowActionButton } from "../action-buttons";

afterEach(cleanup);

describe("RowActionButton", () => {
  it("a disabled button with a reason is one control named by label and reason", () => {
    render(
      <RowActionButton
        label="Xoá"
        icon={<Trash2 />}
        disabled
        disabledReason="Trận đã đánh"
        onClick={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Xoá - Trận đã đánh" })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("a tap on the disabled control opens the reason without firing the action", () => {
    const onClick = vi.fn();
    render(
      <RowActionButton
        label="Xoá"
        icon={<Trash2 />}
        disabled
        disabledReason="Trận đã đánh"
        onClick={onClick}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Xoá - Trận đã đánh" }));

    expect(screen.getByText("Trận đã đánh")).toBeTruthy();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("an enabled button keeps its plain label and fires the action", () => {
    const onClick = vi.fn();
    render(<RowActionButton label="Xoá" icon={<Trash2 />} onClick={onClick} />);

    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));

    expect(onClick).toHaveBeenCalledOnce();
  });
});
