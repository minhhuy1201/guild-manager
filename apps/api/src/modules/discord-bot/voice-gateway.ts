import { ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';

/** Gateway opcodes the one-shot read uses. */
const GATEWAY_OP = { dispatch: 0, identify: 2, invalidSession: 9, hello: 10 };

/** Discord's gateway intent bits the read asks for; neither is privileged. */
const INTENT = { guilds: 0b0000_0001, guildVoiceStates: 0b1000_0000 };

const INTENTS = INTENT.guilds | INTENT.guildVoiceStates;

/** How long the read may take, well above the 2-3 seconds it normally does. */
const TIMEOUT_MS = 10_000;

const NORMAL_CLOSURE = 1000;

export const VOICE_UNAVAILABLE =
  'Không đọc được voice channel từ Discord. Đợi vài giây rồi thử lại.';

const frameSchema = z.object({
  op: z.number(),
  t: z.string().nullish(),
  d: z.unknown(),
});

const guildCreateSchema = z.object({
  id: z.string(),
  voice_states: z.array(
    z.object({ user_id: z.string(), channel_id: z.string().nullable() }),
  ),
  members: z.array(
    z.object({
      nick: z.string().nullish(),
      roles: z.array(z.string()),
      user: z.object({
        id: z.string(),
        username: z.string(),
        global_name: z.string().nullish(),
        bot: z.boolean().optional(),
      }),
    }),
  ),
});

type GuildCreate = z.infer<typeof guildCreateSchema>;

/** What one read needs to know. */
export interface VoiceReadOptions {
  /** Gateway URL from `GET /gateway/bot` */
  url: string;
  botToken: string;
  /** Discord server id */
  serverId: string;
  /** Voice channel to list */
  channelId: string;
  /** Only people holding this role are listed */
  roleId: string;
}

/**
 * The display names of the people in one voice channel who hold a role, bots left out.
 * @param guild - The server as `GUILD_CREATE` describes it
 * @param channelId - The voice channel
 * @param roleId - The role to keep
 * @returns The names as the server shows them, in alphabetical order
 */
function namesInChannel(
  guild: GuildCreate,
  channelId: string,
  roleId: string,
): string[] {
  const inChannel = new Set(
    guild.voice_states
      .filter((state) => state.channel_id === channelId)
      .map((state) => state.user_id),
  );

  // Discord repeats a member in this list; two people may still share a display name.
  const members = new Map(
    guild.members.map((member) => [member.user.id, member]),
  );

  return [...members.values()]
    .filter(
      ({ user, roles }) =>
        inChannel.has(user.id) && !user.bot && roles.includes(roleId),
    )
    .map(({ nick, user }) => nick ?? user.global_name ?? user.username)
    .sort((a, b) => a.localeCompare(b, 'vi'));
}

/**
 * Read who is in a voice channel by opening the gateway, taking the first `GUILD_CREATE` and
 * hanging up.
 *
 * REST only answers for one user at a time. `GUILD_CREATE` carries every voice state plus the
 * members in voice, and arrives within seconds, so a Vercel Function can hold the socket that long.
 *
 * @param options - Where to connect and which channel to list
 * @returns The display names of the role's holders, bots left out
 * @throws ServiceUnavailableException when Discord hangs up, refuses the session or is too slow
 */
export function readVoiceChannelNames({
  url,
  botToken,
  serverId,
  channelId,
  roleId,
}: VoiceReadOptions): Promise<string[]> {
  const socket = new WebSocket(`${url}/?v=10&encoding=json`);

  return new Promise<string[]>((resolve, reject) => {
    const fail = () =>
      reject(new ServiceUnavailableException(VOICE_UNAVAILABLE));
    const timer = setTimeout(() => {
      fail();
      socket.close(NORMAL_CLOSURE);
    }, TIMEOUT_MS);

    // Also runs after a successful read, where rejecting a settled promise does nothing.
    socket.onclose = () => {
      clearTimeout(timer);
      fail();
    };

    socket.onmessage = (event) => {
      try {
        const frame = frameSchema.parse(JSON.parse(String(event.data)));

        if (frame.op === GATEWAY_OP.hello) {
          socket.send(
            JSON.stringify({
              op: GATEWAY_OP.identify,
              d: {
                token: botToken,
                intents: INTENTS,
                properties: {
                  os: 'linux',
                  browser: 'guild-manager',
                  device: 'guild-manager',
                },
              },
            }),
          );
          return;
        }

        if (frame.op === GATEWAY_OP.invalidSession) {
          socket.close(NORMAL_CLOSURE);
          return;
        }

        if (frame.op !== GATEWAY_OP.dispatch || frame.t !== 'GUILD_CREATE') {
          return;
        }

        const guild = guildCreateSchema.parse(frame.d);
        if (guild.id !== serverId) return;

        resolve(namesInChannel(guild, channelId, roleId));
        socket.close(NORMAL_CLOSURE);
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
        socket.close(NORMAL_CLOSURE);
      }
    };
  });
}
