"use client";

import { Copy, Download } from "lucide-react";
import type { FormationAnnouncementLinks } from "@guild/shared/lib";

import { toastError, toastSuccess } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { useAnnouncementLinks } from "../hooks/use-announcement-links";
import type { PreviewSession } from "../lib/discord-preview";
import {
  manualAnnouncementContent,
  manualImageName,
  resolveManualLinks,
} from "../lib/manual-announcement";
import type { FailedAnnouncement } from "../hooks/use-formation-announce";

interface ManualAnnouncementPanelProps {
  /** The send that failed */
  failed: FailedAnnouncement;
  /** The battle day being announced */
  session: PreviewSession;
  /** The Announcement note typed so far, empty when there is none */
  note: string;
}

/**
 * Hand a failed announcement to the admin to post themselves: the text to paste and the images to
 * attach, the same ones the bot would have sent.
 *
 * Posting by hand does not close the day's attendance and sends no direct message: only a send
 * through the bot does either.
 *
 * @param failed - Why the send failed and the images captured for it
 * @param session - The battle day being announced
 * @param note - The Announcement note typed so far
 * @returns The error and the two buttons
 */
export function ManualAnnouncementPanel({
  failed,
  session,
  note,
}: ManualAnnouncementPanelProps) {
  const linksQuery = useAnnouncementLinks();
  const resolved = linksQuery.data ? resolveManualLinks(linksQuery.data) : null;

  /** Put the announcement text on the clipboard, saying in a toast whether it worked. */
  async function copy(links: FormationAnnouncementLinks): Promise<void> {
    const noteOrNull = note.trim() === "" ? null : note.trim();
    const content = manualAnnouncementContent(
      session,
      noteOrNull,
      new Date(),
      links
    );

    try {
      await navigator.clipboard.writeText(content);
    } catch {
      // The browser refused the clipboard (no permission, or not a secure page). Nothing else can
      // reach that refusal, and the admin can still read the text off the preview.
      toastError("Trình duyệt không cho sao chép. Hãy chép tay từ phần xem trước.");
      return;
    }

    toastSuccess("Đã sao chép nội dung thông báo.");
  }

  /**
   * Save one line-up image under the name the bot would have uploaded it with. One button per
   * image: a single click starting several downloads makes the browser ask first, and dismissing
   * that prompt silently drops every image after the first.
   * @param index - Position of the image, 0 for match 1
   */
  function download(index: number): void {
    const link = document.createElement("a");

    link.href = failed.images[index];
    link.download = manualImageName(index);
    link.click();
  }

  return (
    <div className="grid gap-2 rounded-inner border border-destructive/40 p-3 text-sm">
      <p className="text-destructive">{failed.error}</p>
      <p className="text-muted-foreground">
        Bot chưa đăng được. Bạn có thể sao chép nội dung và tải ảnh để tự đăng vào
        channel bang chiến. Đăng tay thì ngày này chưa khoá điểm danh và không
        nhắn riêng ai.
      </p>
      {resolved?.kind === "missing" ? (
        <p className="text-destructive">
          {`Bang chưa chọn ${resolved.missing.join(" và ")} nên chưa tạo được nội dung để sao chép. Đương Gia hoặc ADMIN chọn trong Thiết lập, tab "Bang hội".`}
        </p>
      ) : null}
      {linksQuery.isError ? (
        <p className="text-destructive">{linksQuery.error.message}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={resolved?.kind !== "ready"}
          onClick={() => resolved?.kind === "ready" && copy(resolved.links)}
        >
          <Copy />
          Sao chép nội dung
        </Button>
        {failed.images.map((_, index) => (
          <Button key={index} variant="outline" onClick={() => download(index)}>
            <Download />
            {`Tải ảnh trận ${index + 1}`}
          </Button>
        ))}
      </div>
    </div>
  );
}
