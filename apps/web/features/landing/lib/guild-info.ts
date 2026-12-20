import {
  ClipboardCheck,
  Flag,
  LogIn,
  MessageCircle,
  Swords,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Everything the landing page says about the federation, as constants rather than data from the API.
 *
 * A handful of sentences and two guild names change a few times a year; an endpoint, a table, a
 * shared schema and an admin screen to avoid editing this file once a quarter is the wrong price.
 * Revisit it the day the owner wants to edit the page without a deploy.
 *
 * Copy follows the federation's founding announcement and is a draft until the owner approves it
 * (ticket 15). It states only what the announcement states: no member counts or statistics.
 */

/** One of the federation's two guilds, as the landing page introduces it. */
export interface FederationGuild {
  /** The guild's name as it appears in the app */
  name: string;
  /** One or two short sentences */
  body: string;
}

/** The federation's guilds, in the order the page lists them. */
export const FEDERATION_GUILDS: readonly FederationGuild[] = [
  {
    name: "Mèo Mập Giang Hồ",
    body: "Giang Hồ là anh. Mỗi bang có bản sắc riêng, nhưng ra chiến trường cùng mang một cái tên: Mèo Mập.",
  },
  {
    name: "Mèo Mập Lon Ton",
    body: "Lon Ton là em. Cùng định hướng Hard PvP | Quần Chiến | Bang Chiến, và tất cả đều là anh em một nhà.",
  },
];

/** One of the three things the federation wants a visitor to know before anything else. */
export interface GuildPillar {
  /** Short heading */
  title: string;
  /** Two sentences at most */
  body: string;
  /** Mark shown beside the heading */
  icon: LucideIcon;
}

/** The three pillars, in the order the bento reads them: big cell first. */
export const GUILD_PILLARS: readonly GuildPillar[] = [
  {
    title: "Hard PvP, Quần Chiến, Bang Chiến",
    body: "Một lực lượng chiến đấu có tổ chức, đề cao tinh thần đồng đội, khả năng phối hợp và bản lĩnh trong từng trận. Bang Chiến là trọng tâm; Hard PvP là quần chiến, giao tranh quy mô lớn và rèn kỹ năng thực chiến.",
    icon: Swords,
  },
  {
    title: "Trụ vững ở Bảng A",
    body: "Cạnh tranh thứ hạng, giữ vững thực lực tại Bảng A. Phát triển đội hình PvP và chiến thuật quần chiến.",
    icon: Flag,
  },
  {
    title: "Scrim, Tập Kích, kết nối",
    body: "Tập luyện, thử đội hình và chiến thuật. Kết nối nhân sự, chia sẻ kinh nghiệm, cạnh tranh lành mạnh.",
    icon: Users,
  },
];

/** One step of what joining the federation looks like from the outside. */
export interface JoinStep {
  /** A verb, not a stage number */
  title: string;
  /** One or two short sentences */
  body: string;
  /** Mark shown beside the step's title */
  icon: LucideIcon;
}

/** How someone goes from reading this page to standing in a formation. */
export const JOIN_STEPS: readonly JoinStep[] = [
  {
    title: "Vào server Discord",
    body: "Vào server Liên đoàn Mèo Mập, rồi nhờ ADMIN hoặc Đương Gia cấp role của bang bạn chọn. Chỉ một role bang.",
    icon: MessageCircle,
  },
  {
    title: "Đăng nhập bằng Discord",
    body: "Lần đầu bạn xác nhận tên ingame và phái. App tự xếp bạn vào đúng bang theo role.",
    icon: LogIn,
  },
  {
    title: "Điểm danh mỗi tuần",
    body: "Chọn Có hoặc Không cho từng trận trước hạn. Đội hình xếp theo những người đã báo đi.",
    icon: ClipboardCheck,
  },
];
