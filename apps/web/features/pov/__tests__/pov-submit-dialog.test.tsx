// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mutateAsync, toastSuccess, toastError, matchesQuery } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  matchesQuery: { current: {} as Record<string, unknown> },
}));

vi.mock("../hooks/use-pov", () => ({
  useSubmitPov: () => ({ mutateAsync, isPending: false }),
  usePovMatches: () => matchesQuery.current,
}));
vi.mock("@/hooks/use-session-recovery", () => ({ useSessionRecovery: () => () => false }));
vi.mock("@/components/shared/toast", () => ({ toastSuccess, toastError }));

import { PovSubmitDialog } from "../components/pov-submit-dialog";

const onOpenChange = vi.fn();

const MATCHES = [
  { sessionId: "s1", matchIndex: 2, label: "GW 13/12 · trận 2" },
  { sessionId: "s1", matchIndex: 1, label: "GW 13/12 · trận 1" },
];

/**
 * A stand-in for the match query result.
 * @param overrides - Fields to change
 * @returns The result
 */
function queryResult(overrides: Record<string, unknown> = {}) {
  return {
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    data: MATCHES,
    ...overrides,
  };
}

/** Fill the link and press submit, on the match labelled "trận 2". */
function submitOnMatchTwo() {
  render(<PovSubmitDialog open onOpenChange={onOpenChange} />);
  fireEvent.click(screen.getByRole("button", { name: "GW 13/12 · trận 2" }));
  fireEvent.change(screen.getByLabelText("Link POV"), {
    target: { value: " https://youtu.be/abcdefghijk " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Nộp POV" }));
}

beforeEach(() => {
  matchesQuery.current = queryResult();
});

afterEach(() => {
  cleanup();
  mutateAsync.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  onOpenChange.mockReset();
});

describe("PovSubmitDialog", () => {
  it("offers one labelled button per recent match", () => {
    render(<PovSubmitDialog open onOpenChange={onOpenChange} />);

    expect(screen.getByRole("button", { name: "GW 13/12 · trận 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "GW 13/12 · trận 2" })).toBeTruthy();
  });

  it("says so when there is no match to submit for", () => {
    matchesQuery.current = queryResult({ data: [] });

    render(<PovSubmitDialog open onOpenChange={onOpenChange} />);

    expect(screen.getByText("Chưa có trận nào để nộp POV.")).toBeTruthy();
  });

  it("refuses to submit before a match is chosen", async () => {
    render(<PovSubmitDialog open onOpenChange={onOpenChange} />);
    fireEvent.change(screen.getByLabelText("Link POV"), { target: { value: "https://x.io/a" } });
    fireEvent.click(screen.getByRole("button", { name: "Nộp POV" }));

    expect(await screen.findByText("Chọn một trận trước khi nộp.")).toBeTruthy();
    expect(mutateAsync).not.toHaveBeenCalled();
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
