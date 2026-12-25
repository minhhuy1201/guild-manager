// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QuantityField } from "../quantity-field";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

/**
 * A form around the field, holding the number the way a caller does.
 * @param initial - Starting number
 * @returns Spies on what the field reports and on the form's submits
 */
function renderField(initial: number) {
  const onValueChange = vi.fn();
  const onSubmit = vi.fn();

  function Harness() {
    const [value, setValue] = useState(initial);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(value);
        }}
      >
        <QuantityField
          label="Số lượng"
          max={3}
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setValue(next);
          }}
        />
        <button type="submit">Gửi</button>
      </form>
    );
  }
  render(<Harness />);

  return { onValueChange, onSubmit };
}

const input = () => screen.getByLabelText("Số lượng") as HTMLInputElement;
const minus = () => screen.getByRole("button", { name: "Giảm số lượng" });
const plus = () => screen.getByRole("button", { name: "Tăng số lượng" });
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Gửi" }));

describe("QuantityField", () => {
  it("steps one at a time and stops at 1 and at the max", () => {
    const { onValueChange, onSubmit } = renderField(2);

    fireEvent.click(plus());
    expect(input().value).toBe("3");
    expect(plus().getAttribute("aria-disabled") ?? plus().getAttribute("disabled")).not.toBeNull();
    fireEvent.click(plus());

    fireEvent.click(minus());
    fireEvent.click(minus());
    expect(input().value).toBe("1");
    expect(minus().getAttribute("aria-disabled") ?? minus().getAttribute("disabled")).not.toBeNull();
    fireEvent.click(minus());

    expect(onValueChange.mock.calls).toEqual([[3], [2], [1]]);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(["", "0", "-1", "4", "2.5", "-"])("reports nothing and blocks the form at %j", (typed) => {
    const { onValueChange, onSubmit } = renderField(2);

    type(typed);
    fireEvent.blur(input());
    send();

    expect(input().value).toBe(typed);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("reports a typed number and submits it, also after being cleared", () => {
    const { onSubmit } = renderField(2);

    type("");
    type("3");
    send();

    expect(onSubmit).toHaveBeenCalledWith(3);
  });

  it("starts from 1 when stepping an empty field", () => {
    const { onValueChange } = renderField(2);

    type("");
    fireEvent.click(plus());

    expect(input().value).toBe("1");
    expect(onValueChange).toHaveBeenLastCalledWith(1);
  });

  it("follows a number changed by the caller", () => {
    const { rerender } = render(
      <QuantityField label="Số lượng" max={3} value={1} onValueChange={vi.fn()} />
    );

    rerender(<QuantityField label="Số lượng" max={3} value={3} onValueChange={vi.fn()} />);

    expect(input().value).toBe("3");
  });
});
