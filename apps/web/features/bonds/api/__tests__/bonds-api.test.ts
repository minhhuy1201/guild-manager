import { afterEach, describe, expect, it, vi } from "vitest";

import { mockFetch, requestOf } from "@/lib/__tests__/mock-fetch";

vi.mock("@/features/auth/server", () => ({
  authHeader: () => Promise.resolve({ Authorization: "Bearer access-token-gia" }),
}));

const {
  addBond,
  fetchMemberBonds,
  fetchOwnBonds,
  removeBond,
  saveMemberBonds,
} = await import("../bonds-api");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bonds API", () => {
  it("reads the caller's Bonds with the session's token", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });

    await expect(fetchOwnBonds()).resolves.toEqual({ ok: true, data: [] });

    const { url, init } = requestOf(fetchMock);
    expect(url).toMatch(/\/bonds\/me$/);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer access-token-gia"
    );
  });

  it.each([
    ["PUT", addBond],
    ["DELETE", removeBond],
  ])("sends %s for one member", async (method, write) => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });

    await write("meo-map-k7ma3x");

    const { url, init } = requestOf(fetchMock);
    expect(url).toMatch(/\/bonds\/me\/meo-map-k7ma3x$/);
    expect(init.method).toBe(method);
  });

  it("reads another member's Bonds", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });

    await fetchMemberBonds("meo-map-k7ma3x");

    expect(requestOf(fetchMock).url).toMatch(
      /\/bonds\/members\/meo-map-k7ma3x$/
    );
  });

  it("saves another member's Bonds as the two lists", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });
    const change = { add: ["a"], remove: ["b"] };

    await saveMemberBonds("meo-map-k7ma3x", change);

    const { url, init } = requestOf(fetchMock);
    expect(url).toMatch(/\/bonds\/members\/meo-map-k7ma3x$/);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual(change);
  });

  it("returns the backend's rejection as a value", async () => {
    mockFetch({ status: 404, body: { message: "Không tìm thấy thành viên." } });

    await expect(addBond("x")).resolves.toMatchObject({
      ok: false,
      message: "Không tìm thấy thành viên.",
      statusCode: 404,
    });
  });
});
