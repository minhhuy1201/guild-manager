// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuildClass } from "@guild/shared/enums";

const api = vi.hoisted(() => ({ completeRegistration: vi.fn() }));

vi.mock("../../api/registration-action", () => api);

import { RegistrationForm } from "../registration-form";

afterEach(cleanup);

describe("RegistrationForm", () => {
  it("điền sẵn tên gợi ý, và gửi đúng tên đã sửa cùng phái gợi ý", async () => {
    api.completeRegistration.mockResolvedValue({
      ok: false,
      message: "Bước hoàn tất hồ sơ đã hết hạn, vui lòng đăng nhập lại.",
      statusCode: 401,
    });

    render(
      <RegistrationForm
        token="tok"
        redirect="/pov"
        suggestedName="Nick Server"
        suggestedClass={GuildClass.THIET_Y}
      />
    );

    const name = screen.getByLabelText("Tên ingame") as HTMLInputElement;
    expect(name.value).toBe("Nick Server");

    fireEvent.change(name, { target: { value: "  Tên Trong Game  " } });
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tất" }));

    await waitFor(() =>
      expect(api.completeRegistration).toHaveBeenCalledWith({
        token: "tok",
        name: "Tên Trong Game",
        guildClass: GuildClass.THIET_Y,
      })
    );
    // A refusal keeps the form up with the API's sentence.
    expect((await screen.findByRole("alert")).textContent).toContain("hết hạn");
  });

  it("chưa cho gửi khi chưa có phái gợi ý và chưa chọn", () => {
    render(
      <RegistrationForm
        token="tok"
        redirect={undefined}
        suggestedName="Nick"
        suggestedClass={null}
      />
    );

    const submit = screen.getByRole("button", { name: "Hoàn tất" });
    expect(submit.hasAttribute("disabled")).toBe(true);
  });
});
