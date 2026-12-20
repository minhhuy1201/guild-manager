import { NextResponse, type NextRequest } from "next/server";
import { switchGuildSchema } from "@guild/shared/schemas";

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
