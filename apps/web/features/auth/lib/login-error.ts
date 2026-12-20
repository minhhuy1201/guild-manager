import { WEB_AUTH_ERROR } from "../core/auth-error";

/** The sentence used when the backend sends an error code not in the table. */
const FALLBACK = "Không đăng nhập được, vui lòng thử lại.";

/**
 * The Vietnamese sentence for each error code that can appear on `?error=`.
 * The backend's codes must match `AUTH_ERROR` in `apps/api/src/modules/auth/auth.constant.ts`; the
 * web app's own live in `core/auth-error.ts`.
 */
const MESSAGES: Record<string, string> = {
  "tu-choi": "Bạn đã huỷ đăng nhập bằng Discord.",
  "khong-thuoc-bang":
    "Bạn chưa có quyền vào app: tài khoản Discord này chưa có role bang nào trong server Liên đoàn Mèo Mập. Liên hệ ADMIN hoặc Đương Gia để được cấp role.",
  "trung-role-bang":
    "Bạn đang có role của cả 2 bang. Nhờ ADMIN gỡ 1 role rồi đăng nhập lại.",
  "khong-o-server":
    "Tài khoản Discord này chưa vào server Liên đoàn Mèo Mập.",
  "phien-het-han": "Phiên đăng nhập đã hết hạn, vui lòng thử lại.",
  "discord-loi": "Không kết nối được Discord, vui lòng thử lại sau.",
  [WEB_AUTH_ERROR.notGranted]:
    "Trang đó cần quyền bạn chưa được cấp. Nếu bạn vừa bị đổi quyền, hãy liên hệ ADMIN.",
  [WEB_AUTH_ERROR.sessionInvalid]:
    "Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại - nếu vẫn không vào được, cấu hình máy chủ có thể đang sai, hãy báo ADMIN.",
};

/**
 * Translate the query string's error code into a displayable sentence.
 * @param code - The `?error=` value, undefined when absent
 * @returns The sentence, or null when there is no error to show
 */
export function loginErrorMessage(code: string | undefined): string | null {
  if (!code) return null;

  return MESSAGES[code] ?? FALLBACK;
}
