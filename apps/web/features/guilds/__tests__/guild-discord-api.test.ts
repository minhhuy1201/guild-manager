import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock("@/features/auth/server", () => ({
  authHeader: async () => ({ Authorization: "Bearer token" }),
}));
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiFetch: m.apiFetch,
}));

const api = await import("../api/guild-discord-api");
const { ApiError } = await import("@/lib/api-client");

const HEADERS = { headers: { Authorization: "Bearer token" } };

beforeEach(() => {
  m.apiFetch.mockResolvedValue({ saved: true });
});

describe("guild-discord-api", () => {
  it.each([
    ["fetchGuildDiscordConfig", "/guilds/discord"],
    ["fetchDiscordServerOptions", "/guilds/discord/server"],
    ["fetchClassRoles", "/guilds/class-roles"],
  ] as const)("%s: GET %s kèm token của người gọi", async (name, path) => {
    await expect(api[name]()).resolves.toEqual({
      ok: true,
      data: { saved: true },
    });
    expect(m.apiFetch).toHaveBeenCalledWith(path, HEADERS);
  });

  it("updateGuildDiscordConfig: PUT body JSON tới /guilds/discord", async () => {
    const input = { roleId: "1", channels: {} } as never;

    await api.updateGuildDiscordConfig(input);

    expect(m.apiFetch).toHaveBeenCalledWith("/guilds/discord", {
      method: "PUT",
      body: JSON.stringify(input),
      ...HEADERS,
    });
  });

  it("updateClassRoles: PUT body JSON tới /guilds/class-roles", async () => {
    const input = { CUU_LINH: "1" } as never;

    await api.updateClassRoles(input);

    expect(m.apiFetch).toHaveBeenCalledWith("/guilds/class-roles", {
      method: "PUT",
      body: JSON.stringify(input),
      ...HEADERS,
    });
  });

  // The action returns the backend's message so the client keeps it (a thrown error loses it in production).
  it("API từ chối thì trả giá trị lỗi kèm message và status, không ném", async () => {
    m.apiFetch.mockRejectedValue(new ApiError("Role này đang là role của bang khác.", 409));

    await expect(
      api.updateGuildDiscordConfig({ roleId: "1", channels: {} } as never)
    ).resolves.toEqual({
      ok: false,
      message: "Role này đang là role của bang khác.",
      statusCode: 409,
    });
  });
});
