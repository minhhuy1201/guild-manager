import type { TeamNoticeReport } from "@guild/shared/schemas";

/** What to tell the admin once a retry of the direct messages answered. */
export interface RetryFeedback {
  /** `success` only when every notice of the retry went out */
  tone: "success" | "error";
  message: string;
}

/**
 * The toast that follows "Nhắn lại người lỗi".
 *
 * The dialog's report alone is not enough: a retry that fails the same way leaves it unchanged, and
 * an unchanged screen reads as a button that did nothing.
 *
 * @param retry - What the server answered to the retry alone, before it is merged into the report
 * @returns The tone and sentence of the toast
 */
export function retryFeedback(retry: TeamNoticeReport): RetryFeedback {
  if (retry.totalCount === 0) {
    return {
      tone: "error",
      message: "Không còn tin nào để nhắn lại: đội hình đã lưu không còn những người này.",
    };
  }

  if (retry.sentCount === retry.totalCount) {
    return { tone: "success", message: `Đã nhắn lại được ${retry.sentCount} tin.` };
  }

  if (retry.sentCount === 0) {
    return {
      tone: "error",
      message: `Vẫn chưa nhắn được ${retry.totalCount} tin. Xem lý do trong danh sách.`,
    };
  }

  return {
    tone: "error",
    message: `Nhắn lại được ${retry.sentCount}/${retry.totalCount} tin, số còn lại vẫn lỗi.`,
  };
}
