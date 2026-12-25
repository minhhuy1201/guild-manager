/** The app's route paths — shared by the nav and by programmatic navigation. */
export const ROUTES = {
  landing: "/trang-chu",
  root: "/",
  attendance: "/diem-danh",
  attendanceHistory: "/lich-su-diem-danh",
  classOutlook: "/luu-phai",
  teamBuilder: "/xep-team",
  tactics: "/chien-thuat",
  settings: "/thiet-lap",
  catRace: "/dua-meo",
  pov: "/pov",
  auditLog: "/nhat-ky",
  login: "/dang-nhap",
  loginCallback: "/dang-nhap/discord",
  loginRegistration: "/dang-nhap/hoan-tat",
  switchGuild: "/chon-bang",
} as const;

/**
 * Path of one tactic's editor.
 * @param id - Tactic id
 * @returns The editor route
 */
export function tacticEditorPath(id: string): string {
  return `${ROUTES.tactics}/${encodeURIComponent(id)}`;
}

/**
 * Path of one cat race event's screen.
 * @param id - Event id
 * @returns The event route
 */
export function catRaceEventPath(id: string): string {
  return `${ROUTES.catRace}/${encodeURIComponent(id)}`;
}

/**
 * Path of one battle day's POV page.
 * @param sessionId - Battle day id
 * @returns The day route
 */
export function povDayPath(sessionId: string): string {
  return `${ROUTES.pov}/tran/${encodeURIComponent(sessionId)}`;
}

/**
 * Path of one POV's page, the target of the Discord "Xem POV" button.
 * @param id - POV id
 * @returns The POV route
 */
export function povPath(id: string): string {
  return `${ROUTES.pov}/${encodeURIComponent(id)}`;
}

/**
 * Path of the feature a page belongs to: "/pov/tran/abc" gives "/pov".
 * @param pathname - Path of any page
 * @returns The feature's own page, equal to `pathname` when already there
 */
export function sectionPath(pathname: string): string {
  return `/${pathname.split("/")[1]}`;
}
