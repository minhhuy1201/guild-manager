// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FEDERATION_GUILDS } from "../lib/guild-info";

// The auth barrel behind the call to action reaches the user menu's server actions and so
// `server-only` - harmless here, since no action ever runs.
vi.mock("server-only", () => ({}));

import { FederationGuilds } from "../components/federation-guilds";
import { GuildPillars } from "../components/guild-pillars";
import { JoinSteps } from "../components/join-steps";
import { LandingScreen } from "../components/landing-screen";

afterEach(cleanup);

describe("FederationGuilds", () => {
  it("mỗi bang là một article có tiêu đề cấp 3", () => {
    render(<FederationGuilds />);

    for (const guild of FEDERATION_GUILDS) {
      const heading = screen.getByRole("heading", {
        level: 3,
        name: guild.name,
      });
      expect(heading.closest("article")).not.toBeNull();
    }
  });
});

describe("GuildPillars", () => {
  it("mỗi trụ cột là một article", () => {
    render(<GuildPillars />);

    const region = screen.getByRole("region", {
      name: "Định hướng của liên đoàn",
    });
    const articles = within(region).getAllByRole("article");
    expect(articles).toHaveLength(3);
    for (const article of articles) {
      expect(within(article).getByRole("heading", { level: 2 })).toBeTruthy();
    }
  });
});

describe("JoinSteps", () => {
  it("danh sách bước giữ ngữ nghĩa list", () => {
    render(<JoinSteps />);

    expect(screen.getByRole("list").getAttribute("role")).toBe("list");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
});

describe("LandingScreen", () => {
  it("dựng đủ các khối của liên đoàn", () => {
    render(<LandingScreen isSignedIn={false} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Liên đoàn Mèo Mập" })
    ).toBeTruthy();

    for (const title of [
      "Hard PvP, Quần Chiến, Bang Chiến",
      "Hai bang hội, một mái nhà",
      "Vào liên đoàn thế nào",
    ]) {
      expect(
        screen.getByRole("heading", { level: 2, name: title })
      ).toBeTruthy();
    }
  });

  it("không còn khối lãnh đạo", () => {
    render(<LandingScreen isSignedIn={false} />);

    expect(screen.queryByText("Ban chỉ huy")).toBeNull();
  });

  it("chỉ một nút đăng nhập Discord", () => {
    render(<LandingScreen isSignedIn={false} />);

    expect(
      screen.getAllByRole("button", { name: "Đăng nhập bằng Discord" })
    ).toHaveLength(1);
  });
});
