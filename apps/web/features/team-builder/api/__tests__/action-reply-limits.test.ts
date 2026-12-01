import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { TEAM_COUNT } from "@guild/shared/lib";
import {
  ANNOUNCEMENT_IMAGE_MAX_CHARS,
  ANNOUNCEMENT_NOTE_MAX_CHARS,
  MAX_NOTICES,
  NOTICE_CHARACTER_ID_MAX_CHARS,
  TEAM_IMAGE_MAX_CHARS,
} from "@guild/shared/schemas";
import { describe, expect, it } from "vitest";

import type {
  AnnounceFormationArgs,
  NotifyTeamMembersArgs,
} from "../team-builder-api";

/**
 * The Server Action arguments of this feature, pushed through the real reply codec Next bundles.
 *
 * React's `decodeReply` has limits of its own that no setting in `next.config.ts` reaches: in
 * Next 16.4.6 every string held directly in an array counts against a 1,000,000 budget once the
 * array has two items, and two line-up images tripped it in production ("Maximum array nesting
 * exceeded"). The unit tests mock the action away, so only a test that runs the codec itself sees a
 * bump of `next` or `react` move such a limit — this is the one Dependabot's PRs have to pass.
 *
 * Every argument is built at the largest size the shared schema accepts, so the test answers for
 * any valid send, not just today's typical one.
 */

/** Resolve `next` from this app, the copy the build actually bundles. */
const APP_DIR = fileURLToPath(new URL("../../../../", import.meta.url));
const requireFromApp = createRequire(`${APP_DIR}package.json`);

/** The decoder Next runs its Server Actions through (Turbopack is the default `next build`). */
const SERVER_DECODER = "next/dist/compiled/react-server-dom-turbopack/server.node";
const CLIENT_ENCODER = "next/dist/compiled/react-server-dom-turbopack/client.edge";

/** Generous: a child Node process decoding a few MB, on a slow CI runner. */
const DECODE_TIMEOUT_MS = 30_000;

/** Room for the decoded arguments echoed back; the largest valid body is about 4MB. */
const DECODE_OUTPUT_MAX_BYTES = 16 * 1024 * 1024;

/**
 * Decodes stdin with the server build and prints the arguments back, or the decoder's message.
 * It runs in its own process because the server build refuses to load without the `react-server`
 * condition, which would break every other import in this one.
 */
const DECODE_SCRIPT = `
const { decodeReply } = require(${JSON.stringify(SERVER_DECODER)});
let body = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { body += chunk; });
process.stdin.on("end", async () => {
  try {
    const args = await decodeReply(body, {});
    process.stdout.write(JSON.stringify({ ok: true, args }));
  } catch (error) {
    process.stdout.write(JSON.stringify({ ok: false, message: error.message }));
  }
});
`;

type DecodeOutcome =
  | { ok: true; args: unknown[] }
  | { ok: false; message: string };

/**
 * Encode the arguments the way the browser does, then decode them the way the server does.
 * @param args - The action's arguments, in call order
 * @returns The decoded arguments, or the decoder's error message
 */
async function roundTrip(args: unknown[]): Promise<DecodeOutcome> {
  const { encodeReply } = requireFromApp(CLIENT_ENCODER) as {
    encodeReply: (value: unknown[]) => Promise<string | FormData>;
  };
  const body = await encodeReply(args);

  // Plain data always encodes to a string; FormData would mean a type the codec streams separately.
  if (typeof body !== "string") throw new Error("Expected a string reply body.");

  const child = spawnSync(
    process.execPath,
    ["--conditions=react-server", "-e", DECODE_SCRIPT],
    {
      cwd: APP_DIR,
      input: body,
      encoding: "utf8",
      timeout: DECODE_TIMEOUT_MS,
      maxBuffer: DECODE_OUTPUT_MAX_BYTES,
    }
  );

  if (child.status !== 0) {
    throw new Error(
      `Decoder process failed (status ${child.status}, signal ${child.signal}): ${child.error ?? child.stderr}`
    );
  }

  return JSON.parse(child.stdout) as DecodeOutcome;
}

/** A webp data URL exactly `length` characters long. */
function webpOfLength(length: number): string {
  const prefix = "data:image/webp;base64,";

  return prefix + "A".repeat(length - prefix.length);
}

/** A day is played over at most 2 matches. */
const MAX_MATCHES = 2;

describe("Server Action reply limits", () => {
  it("decodes an announcement of two line-ups at the largest valid size", async () => {
    const args: AnnounceFormationArgs = {
      sessionId: "session-1",
      images: Array.from({ length: MAX_MATCHES }, () => ({
        src: webpOfLength(ANNOUNCEMENT_IMAGE_MAX_CHARS),
      })),
      note: "x".repeat(ANNOUNCEMENT_NOTE_MAX_CHARS),
    };

    await expect(roundTrip([args])).resolves.toEqual({ ok: true, args: [args] });
  });

  it("decodes a member notice with every team image and notice at the largest valid size", async () => {
    const args: NotifyTeamMembersArgs = {
      sessionId: "session-1",
      notices: Array.from({ length: MAX_NOTICES }, (_, index) => ({
        characterId: String(index).padStart(NOTICE_CHARACTER_ID_MAX_CHARS, "c"),
        matchIndex: (index % MAX_MATCHES) + 1,
      })),
      teamImages: Array.from({ length: TEAM_COUNT * MAX_MATCHES }, (_, index) => ({
        matchIndex: (index % MAX_MATCHES) + 1,
        team: Math.floor(index / MAX_MATCHES) + 1,
        image: webpOfLength(TEAM_IMAGE_MAX_CHARS),
      })),
      note: "x".repeat(ANNOUNCEMENT_NOTE_MAX_CHARS),
    };

    await expect(roundTrip([args])).resolves.toEqual({ ok: true, args: [args] });
  });
});
