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

  it.each([
    ["  ", null, "Nhập tên ingame và chọn lưu phái để hoàn tất."],
    ["  ", GuildClass.THIET_Y, "Nhập tên ingame để hoàn tất."],
    ["Nick", null, "Chọn lưu phái để hoàn tất."],
  ])(
    "nói còn thiếu gì khi tên là %j và phái là %s",
    (suggestedName, suggestedClass, sentence) => {
      render(
        <RegistrationForm
          token="tok"
          redirect={undefined}
          suggestedName={suggestedName}
          suggestedClass={suggestedClass}
        />
      );

      const submit = screen.getByRole("button", { name: "Hoàn tất" });
      expect(submit.hasAttribute("disabled")).toBe(true);
      const hintId = submit.getAttribute("aria-describedby") ?? "";
      expect(document.getElementById(hintId)?.textContent).toBe(sentence);
    }
  );

  it("bỏ câu và mở nút khi đã đủ, không nhắc lại lúc đang gửi", async () => {
    api.completeRegistration.mockReturnValue(new Promise(() => {}));
    render(
      <RegistrationForm
        token="tok"
        redirect={undefined}
        suggestedName=""
        suggestedClass={GuildClass.THIET_Y}
      />
    );
    const name = screen.getByLabelText("Tên ingame");
    const submit = screen.getByRole("button", { name: "Hoàn tất" });

    fireEvent.change(name, { target: { value: "Nick" } });

    expect(screen.queryByText(/để hoàn tất/)).toBeNull();
    expect(submit.hasAttribute("disabled")).toBe(false);
    expect(submit.hasAttribute("aria-describedby")).toBe(false);

    fireEvent.click(submit);
    await waitFor(() => expect(submit.textContent).toContain("Đang tạo hồ sơ"));
    fireEvent.change(name, { target: { value: "" } });

    expect(screen.queryByText(/để hoàn tất/)).toBeNull();
    expect(submit.hasAttribute("aria-describedby")).toBe(false);
  });
});
