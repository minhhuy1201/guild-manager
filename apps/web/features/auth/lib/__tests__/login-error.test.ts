import { describe, expect, it } from "vitest";

import { WEB_AUTH_ERROR } from "../../core/auth-error";
import { loginErrorMessage } from "../login-error";

describe("loginErrorMessage", () => {
  it("dịch mã lỗi backend sang câu tiếng Việt", () => {
    expect(loginErrorMessage("khong-thuoc-bang")).toBe(
      "Bạn chưa có quyền vào app: tài khoản Discord này chưa có role bang nào trong server Liên đoàn Mèo Mập. Liên hệ ADMIN hoặc Đương Gia để được cấp role."
    );
    expect(loginErrorMessage("trung-role-bang")).toBe(
      "Bạn đang có role của cả 2 bang. Nhờ ADMIN gỡ 1 role rồi đăng nhập lại."
    );
    expect(loginErrorMessage("khong-o-server")).toBe(
      "Tài khoản Discord này chưa vào server Liên đoàn Mèo Mập."
    );
    expect(loginErrorMessage("tu-choi")).toBe(
      "Bạn đã huỷ đăng nhập bằng Discord."
    );
  });

  it("không có mã thì không hiện gì; mã lạ thì hiện câu chung", () => {
    expect(loginErrorMessage(undefined)).toBeNull();
    expect(loginErrorMessage("gi-do-la")).toBe(
      "Không đăng nhập được, vui lòng thử lại."
    );
  });

  it("dịch cả mã do chính web app đặt ra", () => {
    // Being thrown out of /xep-team or /thiet-lap: this used to be a mute redirect.
    const message = loginErrorMessage(WEB_AUTH_ERROR.notGranted);

    expect(message).toContain("ADMIN");
    expect(message).not.toBe("Không đăng nhập được, vui lòng thử lại.");
  });
});
