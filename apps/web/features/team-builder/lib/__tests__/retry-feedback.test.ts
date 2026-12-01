import { describe, expect, it } from "vitest";
import type { TeamNoticeReport } from "@guild/shared/schemas";

import { retryFeedback } from "../retry-feedback";

/**
 * A retry's report with only the counts a test cares about.
 * @param sentCount - Notices that went out
 * @param totalCount - Notices the retry covered
 * @returns The report
 */
function retry(sentCount: number, totalCount: number): TeamNoticeReport {
  return {
    sentCount,
    totalCount,
    blocked: [],
    missingDiscordId: [],
    notPresent: [],
    unsent: [],
  };
}

describe("retryFeedback", () => {
  it("gửi được hết thì báo thành công kèm số tin", () => {
    expect(retryFeedback(retry(4, 4))).toEqual({
      tone: "success",
      message: "Đã nhắn lại được 4 tin.",
    });
  });

  it("không gửi được tin nào thì báo lỗi, không im lặng", () => {
    expect(retryFeedback(retry(0, 4))).toMatchObject({ tone: "error" });
    expect(retryFeedback(retry(0, 4)).message).toContain("4 tin");
  });

  it("gửi được một phần thì vẫn là lỗi, nói rõ bao nhiêu", () => {
    expect(retryFeedback(retry(1, 4))).toMatchObject({ tone: "error" });
    expect(retryFeedback(retry(1, 4)).message).toContain("1/4");
  });

  it("server không còn ai để nhắn thì báo lỗi", () => {
    expect(retryFeedback(retry(0, 0)).tone).toBe("error");
  });
});
