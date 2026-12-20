// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  createGuest: vi.fn(),
  updateGuest: vi.fn(),
  deleteGuest: vi.fn(),
}));
const invalidate = vi.hoisted(() => vi.fn());
const useInvalidate = vi.hoisted(() => vi.fn());

vi.mock("../../api/team-builder-api", () => api);
vi.mock("@/hooks/use-invalidate", () => ({
  useInvalidate: (topic: string) => {
    useInvalidate(topic);
    return invalidate;
  },
}));

import {
  useCreateGuest,
  useDeleteGuest,
  useUpdateGuest,
} from "../use-guest-mutations";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Wrapper giving a hook a fresh query client.
 * @param props - Children to wrap
 */
function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient();

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

afterEach(cleanup);

const REJECTED = {
  ok: false,
  message: "Bang đã có khách trùng tên này.",
  statusCode: 409,
};

describe.each([
  ["useCreateGuest", useCreateGuest, api.createGuest, { name: "A" }, [{ name: "A" }]],
  [
    "useUpdateGuest",
    useUpdateGuest,
    api.updateGuest,
    { id: "g1", input: { name: "B" } },
    ["g1", { name: "B" }],
  ],
  ["useDeleteGuest", useDeleteGuest, api.deleteGuest, "g1", ["g1"]],
] as const)("%s", (_name, useHook, action, variables, args) => {
  const run = (result: { current: { mutateAsync: unknown } }) =>
    (result.current.mutateAsync as (v: unknown) => Promise<unknown>)(variables);

  it("calls the API, unwraps the data and invalidates the formation topic", async () => {
    action.mockResolvedValue({ ok: true, data: "kết quả" });
    const { result } = renderHook(() => useHook(), { wrapper });

    await act(async () => {
      await expect(run(result)).resolves.toBe("kết quả");
    });

    expect(action).toHaveBeenCalledWith(...args);
    expect(useInvalidate).toHaveBeenCalledWith("formation");
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it("rejects with the backend's ApiError and does not invalidate", async () => {
    action.mockResolvedValue(REJECTED);
    const { result } = renderHook(() => useHook(), { wrapper });

    await act(async () => {
      await expect(run(result)).rejects.toMatchObject({
        name: "ApiError",
        message: REJECTED.message,
        statusCode: 409,
      });
    });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
