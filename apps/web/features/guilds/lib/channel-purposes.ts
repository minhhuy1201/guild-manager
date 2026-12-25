import {
  CalendarOff,
  Megaphone,
  ScanSearch,
  ScrollText,
  ShieldAlert,
  Swords,
  Video,
  type LucideIcon,
} from "lucide-react";
import { BotChannelPurpose } from "@guild/shared/enums";

/** How the settings tab presents one channel purpose. */
interface ChannelPurposeDisplay {
  icon: LucideIcon;
  /** What the bot does with the channel, in one short sentence */
  hint: string;
}

/** Icon and hint per channel purpose, so seven channel dropdowns can be told apart at a glance. */
export const CHANNEL_PURPOSE_DISPLAY: Record<
  BotChannelPurpose,
  ChannelPurposeDisplay
> = {
  [BotChannelPurpose.BANG_CHIEN]: {
    icon: Swords,
    hint: "Bot đăng đội hình bang chiến và nhắc điểm danh ở đây.",
  },
  [BotChannelPurpose.BAO_BAN]: {
    icon: CalendarOff,
    hint: "Nơi thành viên báo bận, được dẫn link trong tin đội hình.",
  },
  [BotChannelPurpose.NGHICH_THUY_HAN]: {
    icon: ScrollText,
    hint: "Được dẫn link trong lời chào người mới.",
  },
  [BotChannelPurpose.KHAM_ACC]: {
    icon: ScanSearch,
    hint: "Nơi người mới đăng trang bị, được dẫn link trong lời chào.",
  },
  [BotChannelPurpose.GENERAL_NOTI]: {
    icon: Megaphone,
    hint: "Bot đăng tổng kết đua mèo ở đây.",
  },
  [BotChannelPurpose.ADMIN_ALERT]: {
    icon: ShieldAlert,
    hint: "Bot báo lượt chạy lỗi và thành viên không nhắn được.",
  },
  [BotChannelPurpose.POV]: {
    icon: Video,
    hint: "Bot đăng POV mới nộp ở đây.",
  },
};
