// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { allowLeave, hasUnsavedWork, useUnsavedWork } from "../use-unsaved-work";

afterEach(cleanup);

/**
 * Fire what a reload or a closed tab fires.
 * @returns Whether the browser was asked to confirm
 */
function isLeaveQuestioned(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("useUnsavedWork", () => {
  it("chỉ cảnh báo rời trang khi còn thay đổi chưa lưu", () => {
    const { rerender, unmount } = renderHook((dirty: boolean) => useUnsavedWork(dirty), {
      initialProps: false,
    });
    expect(hasUnsavedWork()).toBe(false);
    expect(isLeaveQuestioned()).toBe(false);

    rerender(true);
    expect(hasUnsavedWork()).toBe(true);
    expect(isLeaveQuestioned()).toBe(true);

    unmount();
    expect(hasUnsavedWork()).toBe(false);
    expect(isLeaveQuestioned()).toBe(false);
  });

  it("còn một nơi có bản nháp thì trang vẫn có bản nháp", () => {
    const first = renderHook(() => useUnsavedWork(true));
    renderHook(() => useUnsavedWork(true));

    first.unmount();

    expect(hasUnsavedWork()).toBe(true);
  });

  it("đã đồng ý rời thì trình duyệt không hỏi nữa, bản nháp mới lại được giữ", () => {
    const first = renderHook(() => useUnsavedWork(true));

    allowLeave();
    expect(isLeaveQuestioned()).toBe(false);

    first.unmount();
    renderHook(() => useUnsavedWork(true));
    expect(isLeaveQuestioned()).toBe(true);
  });
});
