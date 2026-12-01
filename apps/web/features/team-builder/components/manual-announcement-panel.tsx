"use client";

import { Copy, Download } from "lucide-react";

import { toastError, toastSuccess } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { ANNOUNCEMENT_LINKS } from "@/config/discord";
import type { PreviewSession } from "../lib/discord-preview";
import {
  manualAnnouncementContent,
  manualImageName,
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
  /** Put the announcement text on the clipboard, saying in a toast whether it worked. */
  async function copy(): Promise<void> {
    const noteOrNull = note.trim() === "" ? null : note.trim();
    const content = manualAnnouncementContent(
      session,
      noteOrNull,
      new Date(),
      ANNOUNCEMENT_LINKS
    );

    try {
      await navigator.clipboard.writeText(content);
    } catch {
      // The browser refused the clipboard (no permission, or not a secure page). Nothing else can
      // reach that refusal, and the admin can still read the text off the preview.
      toastError("Trình duyệt không cho copy. Hãy chép tay từ phần xem trước.");
      return;
    }

    toastSuccess("Đã copy nội dung thông báo.");
  }

  /** Save every line-up image under the name the bot would have uploaded it with. */
  function download(): void {
    failed.images.forEach((src, index) => {
      const link = document.createElement("a");

      link.href = src;
      link.download = manualImageName(index);
      link.click();
    });
  }

  return (
    <div className="grid gap-2 rounded-inner border border-destructive/40 p-3 text-sm">
      <p className="text-destructive">{failed.error}</p>
      <p className="text-muted-foreground">
        Bot chưa đăng được. Bạn có thể copy nội dung và tải ảnh để tự đăng vào
        channel bang chiến. Đăng tay thì ngày này chưa khoá điểm danh và không
        nhắn riêng ai.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={copy}>
          <Copy />
          Copy nội dung
        </Button>
        <Button variant="outline" onClick={download}>
          <Download />
          {`Tải ${failed.images.length} ảnh đội hình`}
        </Button>
      </div>
    </div>
  );
}
