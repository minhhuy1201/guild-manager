import { afterEach, describe, expect, it, vi } from "vitest";

import { mockFetch, requestOf } from "@/lib/__tests__/mock-fetch";

vi.mock("@/features/auth/server", () => ({
  authHeader: () => Promise.resolve({ Authorization: "Bearer access-token-gia" }),
}));

const {
  announceFormation,
  createGuest,
  deleteGuest,
  fetchFormationWeeks,
  fetchGuests,
  updateGuest,
  fetchFormations,
  fetchTeamSettings,
  notifyTeamMembers,
  saveFormation,
  saveTeamSettings,
} = await import("../team-builder-api");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("team builder API", () => {
  it("lists formation weeks with the session's token", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });

    await expect(fetchFormationWeeks()).resolves.toEqual({ ok: true, data: [] });

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/weeks");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer access-token-gia"
    );
  });

  it("reads the open week's formations when no weekStart is given", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });

    await fetchFormations();

    expect(requestOf(fetchMock).url).not.toContain("weekStart");
  });

  it("sends weekStart for a chosen week", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: [] } });

    await fetchFormations("2026-07-20");

    expect(requestOf(fetchMock).url).toContain("?weekStart=2026-07-20");
  });

  it("puts the matches and version under the escaped session id", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: { sessionId: "a b" } } });

    await saveFormation({ sessionId: "a b", matches: [], version: 3 });

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/formations/a%20b");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({ matches: [], version: 3 });
  });

  it("returns a version conflict as a value", async () => {
    mockFetch({ status: 412, body: { message: "Đội hình đã đổi" } });

    await expect(
      saveFormation({ sessionId: "s1", matches: [], version: 1 })
    ).resolves.toEqual({ ok: false, message: "Đội hình đã đổi", statusCode: 412 });
  });

  it("lists the Guild's Guests with the session's token", async () => {
    const guests = [{ id: "g1", name: "Khách", guildClass: "TO_VAN" }];
    const fetchMock = mockFetch({ status: 200, body: { data: guests } });

    await expect(fetchGuests()).resolves.toEqual({ ok: true, data: guests });

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/guests");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer access-token-gia"
    );
  });

  it("posts a new Guest", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });
    const input = { name: "Khách", guildClass: "TO_VAN" };

    await createGuest(input as never);

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/guests");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual(input);
  });

  it("returns a taken Guest name as a value", async () => {
    mockFetch({ status: 409, body: { message: "Bang đã có khách trùng tên này." } });

    await expect(
      createGuest({ name: "Khách", guildClass: "TO_VAN" } as never)
    ).resolves.toEqual({
      ok: false,
      message: "Bang đã có khách trùng tên này.",
      statusCode: 409,
    });
  });

  it("patches a Guest under the escaped id", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });

    await updateGuest("a b", { name: "Mới" });

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/guests/a%20b");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ name: "Mới" });
  });

  it("deletes a Guest under the escaped id", async () => {
    const fetchMock = mockFetch({ status: 204, body: undefined });

    await deleteGuest("a b");

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/guests/a%20b");
    expect(init.method).toBe("DELETE");
  });

  it("reads the team settings", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });

    await fetchTeamSettings();

    expect(requestOf(fetchMock).url).toContain("/team-builder/team-settings");
  });

  it("puts the team settings", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });
    const input = { names: {}, colors: {}, icons: {}, version: 1 };

    await saveTeamSettings(input as never);

    const { init } = requestOf(fetchMock);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual(input);
  });

  it("posts only the images when announcing", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });

    await announceFormation({ sessionId: "a b", images: [{ src: "data:image/png;base64,x" }] });

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/formations/a%20b/announce");
    expect(JSON.parse(String(init.body))).toEqual({
      images: ["data:image/png;base64,x"],
    });
  });

  it("posts the note next to the images when announcing", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });

    await announceFormation({
      sessionId: "s1",
      images: [{ src: "data:image/webp;base64,AQID" }],
      note: "Đổi map trận 2",
    });

    expect(JSON.parse(String(requestOf(fetchMock).init.body))).toEqual({
      images: ["data:image/webp;base64,AQID"],
      note: "Đổi map trận 2",
    });
  });

  it("posts only the notices when notifying members", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });

    await notifyTeamMembers({ sessionId: "a b", notices: [] });

    const { url, init } = requestOf(fetchMock);
    expect(url).toContain("/team-builder/formations/a%20b/notify-members");
    expect(JSON.parse(String(init.body))).toEqual({ notices: [] });
  });

  it("posts the note next to the notices when notifying members", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });

    await notifyTeamMembers({ sessionId: "s1", note: "Mang giáp" });

    expect(JSON.parse(String(requestOf(fetchMock).init.body))).toEqual({
      note: "Mang giáp",
    });
  });

  it("posts the team images next to the notices when notifying members", async () => {
    const fetchMock = mockFetch({ status: 200, body: { data: {} } });
    const teamImages = [{ matchIndex: 1, team: 3, image: "data:image/webp;base64,AQID" }];

    await notifyTeamMembers({ sessionId: "s1", teamImages });

    expect(JSON.parse(String(requestOf(fetchMock).init.body))).toEqual({ teamImages });
  });
});
