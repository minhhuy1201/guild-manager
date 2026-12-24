import { NextResponse, type NextRequest } from "next/server";
import { switchGuildSchema } from "@guild/shared/schemas";

import { fetchMe } from "@/features/auth/server";
import { setActiveGuild } from "@/features/guilds/server";

/** Shown when the body is not `{ guildId }`: only a hand-made request sends that. */
const INVALID_BODY_MESSAGE = "Yêu cầu chọn bang không hợp lệ.";

/**
 * Route "/chon-bang" - writes the Guild an Admin manages, then the picker reloads the page.
 *
 * A Route Handler rather than a Server Action: its answer is a bare status, so the reload has no
 * streamed re-render to cut off.
 * @param request - Request whose JSON body is `{ guildId }`
 * @returns 204 on success, otherwise the status and `{ message }` to show
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = switchGuildSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!body.success) {
    return NextResponse.json({ message: INVALID_BODY_MESSAGE }, { status: 400 });
  }

  const result = await setActiveGuild(body.data.guildId);
  if (!result.ok) {
    return NextResponse.json(
      { message: result.message },
      { status: result.statusCode }
    );
  }

  return new NextResponse(null, { status: 204 });
}

/**
 * Route "/chon-bang" - reads the Guild this browser's requests act on now, for a tab to compare with
 * the one it shows.
 * @returns `{ guildId }`, otherwise the status and `{ message }`
 */
export async function GET(): Promise<NextResponse> {
  const me = await fetchMe();
  if (!me.ok) {
    return NextResponse.json(
      { message: me.message },
      { status: me.statusCode }
    );
  }

  return NextResponse.json({ guildId: me.data.activeGuild.id });
}
