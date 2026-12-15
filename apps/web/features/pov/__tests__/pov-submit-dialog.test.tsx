// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { mutateAsync, toastSuccess, toastError } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../hooks/use-pov", () => ({
  useSubmitPov: () => ({ mutateAsync, isPending: false }),
}));
vi.mock("@/hooks/use-session-recovery", () => ({ useSessionRecovery: () => () => false }));
vi.mock("@/components/shared/toast", () => ({ toastSuccess, toastError }));

import { PovSubmitDialog } from "../components/pov-submit-dialog";

const onOpenChange = vi.fn();

/** Fill the link and press submit, on match 2. */
function submitOnMatchTwo() {
  render(<PovSubmitDialog open onOpenChange={onOpenChange} sessionId="s1" matchCount={2} />);
  fireEvent.click(screen.getByRole("button", { name: "Trận 2" }));
  fireEvent.change(screen.getByLabelText("Link POV"), {
    target: { value: " https://youtu.be/abcdefghijk " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Nộp POV" }));
}

afterEach(() => {
  cleanup();
  mutateAsync.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  onOpenChange.mockReset();
});

describe("PovSubmitDialog", () => {
  it("offers one button per match", () => {
    render(<PovSubmitDialog open onOpenChange={onOpenChange} sessionId="s1" matchCount={2} />);

    expect(screen.getByRole("button", { name: "Trận 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Trận 2" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Trận 3" })).toBeNull();
  });

  it("sends the chosen match and trimmed link, confirms and closes", async () => {
    mutateAsync.mockResolvedValue({ posted: true });

    submitOnMatchTwo();

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã nộp POV."));
    expect(mutateAsync).toHaveBeenCalledWith({
      sessionId: "s1",
      matchIndex: 2,
      url: "https://youtu.be/abcdefghijk",
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("warns when the POV was saved but not posted to Discord", async () => {
    mutateAsync.mockResolvedValue({ posted: false, reason: "NO_CHANNEL" });

    submitOnMatchTwo();

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(expect.stringContaining("chưa cấu hình kênh POV"))
    );
  });

  it("keeps the dialog up with the server's sentence when the submit is refused", async () => {
    mutateAsync.mockRejectedValue(new Error("Trận chưa bắt đầu, chưa nộp được POV."));

    submitOnMatchTwo();

    expect(await screen.findByText("Trận chưa bắt đầu, chưa nộp được POV.")).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
