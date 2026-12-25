/**
 * Vietnamese name per write route, keyed by the exact `action` the API logs: method, then the route
 * as written in its controller. A new write route gets a line here; bot and move actions are already
 * readable and have none.
 */
const AUDIT_ACTION_LABEL: ReadonlyMap<string, string> = new Map([
  ["POST /api/attendance", "Điểm danh"],
  ["PUT /api/auto-attend/me", "Bật/tắt tự động điểm danh"],
  ["POST /api/leaves", "Khai nghỉ phép"],
  ["POST /api/leaves/:id/cancel", "Huỷ nghỉ phép"],
  ["POST /api/battle-sessions", "Thêm trận scrim"],
  ["PATCH /api/battle-sessions/:id", "Sửa trận"],
  ["POST /api/battle-sessions/:id/reopen-attendance", "Mở lại điểm danh"],
  ["DELETE /api/battle-sessions/:id", "Xoá trận scrim"],
  ["PATCH /api/bonds/members/:id", "Khai hộ Nhất Tuyến Khiên"],
  ["PUT /api/bonds/me/:characterId", "Khai Nhất Tuyến Khiên"],
  ["DELETE /api/bonds/me/:characterId", "Gỡ Nhất Tuyến Khiên"],
  ["POST /api/cat-races", "Tạo đợt đua"],
  ["PATCH /api/cat-races/:id", "Sửa đợt đua"],
  ["DELETE /api/cat-races/:id", "Xoá đợt đua"],
  ["PUT /api/cat-races/:id/participants", "Đặt người tham gia đua"],
  ["POST /api/cat-races/:id/prizes", "Thêm hạng mục đua"],
  ["PATCH /api/cat-races/:id/prizes/:prizeId", "Sửa hạng mục đua"],
  ["DELETE /api/cat-races/:id/prizes/:prizeId", "Xoá hạng mục đua"],
  ["PUT /api/cat-races/:id/prizes/:prizeId/entrants", "Đặt danh sách đua của hạng mục"],
  ["POST /api/cat-races/:id/rounds", "Đua một vòng"],
  ["POST /api/cat-races/:id/rounds/:roundId/void", "Huỷ vòng đua"],
  ["POST /api/cat-races/:id/end", "Kết thúc đợt đua"],
  ["POST /api/cat-races/:id/announce", "Đăng tổng kết đua lên Discord"],
  ["POST /api/characters", "Thêm thành viên"],
  ["PATCH /api/characters/:id", "Sửa thành viên"],
  ["DELETE /api/characters/:id", "Xoá thành viên"],
  ["PUT /api/class-surveys/:id/answers/me", "Trả lời khảo sát lưu phái"],
  ["PUT /api/guilds/discord", "Lưu role và kênh Discord của bang"],
  ["PUT /api/guilds/class-roles", "Lưu role phái"],
  ["POST /api/povs", "Nộp POV"],
  ["DELETE /api/povs/:id", "Xoá POV"],
  ["PUT /api/povs/:id/hidden", "Ẩn/hiện POV"],
  ["POST /api/povs/:id/open", "Mở POV"],
  ["PUT /api/tactics/insignia/:key", "Đổi tên Quân hiệu"],
  ["DELETE /api/tactics/insignia/:key", "Khôi phục tên Quân hiệu"],
  ["POST /api/tactics/token-presets", "Thêm quân cờ"],
  ["DELETE /api/tactics/token-presets/:id", "Xoá quân cờ"],
  ["POST /api/tactics", "Tạo chiến thuật"],
  ["PATCH /api/tactics/:id", "Sửa thông tin chiến thuật"],
  ["PUT /api/tactics/:id/stages", "Lưu bản vẽ chiến thuật"],
  ["DELETE /api/tactics/:id", "Xoá chiến thuật"],
  ["PUT /api/team-builder/formations/:sessionId", "Lưu đội hình"],
  ["PUT /api/team-builder/team-settings", "Lưu tên, màu và biểu tượng đội"],
  ["POST /api/team-builder/formations/:sessionId/announce", "Gửi thông báo đội hình"],
  ["POST /api/team-builder/formations/:sessionId/notify-members", "Nhắn riêng đội hình"],
  ["POST /api/team-builder/guests", "Thêm khách"],
  ["PATCH /api/team-builder/guests/:id", "Sửa khách"],
  ["DELETE /api/team-builder/guests/:id", "Xoá khách"],
]);

/**
 * The Vietnamese name of a logged action.
 * @param action - The action as logged
 * @returns The name, or null when the action has none and reads as it is
 */
export function auditActionLabel(action: string): string | null {
  return AUDIT_ACTION_LABEL.get(action) ?? null;
}
