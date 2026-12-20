import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { ROUTES } from "@/config/routes";
import {
  AttendanceHistoryScope,
  AttendanceLogTable,
  AttendanceSummaryDashboard,
  AttendanceTabs,
} from "@/features/attendance";
import { getSession } from "@/features/auth/server";

export const metadata: Metadata = {
  title: "Lịch sử điểm danh - Liên đoàn Mèo Mập",
  description: "Lịch sử điểm danh của các thành viên bang hội",
};

/**
 * Route "/lich-su-diem-danh" — the attendance history page.
 * The whole guild's history, for every signed-in member: attendance is shared information, so the
 * page is the same whatever the role.
 * @returns The week and battle day pickers, the per-class summary dashboard and the attendance
 * history table (which carries its own filters)
 */
export default async function AttendanceHistoryPage() {
  const session = await getSession();

  // proxy.ts already blocked visitors; this branch only tells TypeScript `session` is not null.
  if (!session) redirect(ROUTES.login);

  return (
    <>
      <PageHeader
        banner="history"
        isPlainOnPhone
        title="Lịch sử điểm danh"
        description="Câu trả lời của cả bang theo từng trận và từng lưu phái."
      />
      <AttendanceTabs active="history" />
      <AttendanceHistoryScope />
      <AttendanceSummaryDashboard />
      <AttendanceLogTable />
    </>
  );
}
