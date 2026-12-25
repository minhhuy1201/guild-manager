import { NOT_GRANTED } from '../require-command';
import { GuildRole } from '@guild/shared/enums';

import { TOKEN_TYPE } from '../../../common';
import type { CommandDeps } from '../commands/command.types';
import { thongBaoCommand } from '../commands/thong-bao.command';
import { INTERACTION_RESPONSE_TYPE, MESSAGE_FLAG } from '../discord.constants';
import type { GuildDiscordConfig } from '@guild/shared/schemas';
import {
  channelsOver,
  FULL_CONFIG,
  GUILD_ROLE_ID,
  guildDiscordConfig,
} from './guild-discord.fixture';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

const INTERACTION = {
  type: 2 as const,
  channel_id: '424242',
  application_id: '777',
  token: 'interaction-token',
  data: { name: 'thong-bao' },
  member: { user: { id: '111' } },
};

/**
 * Build deps around one resolved actor.
 * @param resolved - What ActorResolver.resolve returns
 * @returns Stubbed deps holding no battle session
 */
function makeDeps(
  resolved: unknown,
  discord: GuildDiscordConfig = FULL_CONFIG,
): CommandDeps {
  return {
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    actors: { resolve: jest.fn().mockResolvedValue(resolved) },
    battleSessions: { listByWeek: jest.fn().mockResolvedValue([]) },
    characters: {},
    attendance: {},
    channels: channelsOver(discord).channels,
    links: { webOrigin: 'https://mmgh-nth.vercel.app' },
  } as never;
}

/**
 * A resolved actor carrying the given role.
 * @param role - Guild role the caller signs in with
 * @returns The shape ActorResolver.resolve returns
 */
function actor(role: GuildRole): unknown {
  return {
    actor: { sub: '111', role, type: TOKEN_TYPE.access },
    guildId: GUILD,
    character: {
      guildId: GUILD,
      id: 'meo-beo-k7ma3x',
      name: 'Mèo Béo',
      discordId: '111',
    },
  };
}

describe('/thong-bao', () => {
  it('admin đăng được thông báo công khai có mention role', async () => {
    const reply = await thongBaoCommand.execute(
      INTERACTION,
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.channelMessageWithSource);
    expect(reply.data.flags).toBeUndefined();
    expect(reply.data.content).toBe(`<@&${GUILD_ROLE_ID}>`);
  });

  it('nút mở website mang bang người gõ', async () => {
    const reply = await thongBaoCommand.execute(
      INTERACTION,
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.data.components![0].components[3]).toMatchObject({
      url: 'https://mmgh-nth.vercel.app/dang-nhap?redirect=%2Fdiem-danh%3Fbang%3Dgiang-ho',
    });
  });

  it('đọc lịch của bang người gõ', async () => {
    const listByWeek = jest.fn().mockResolvedValue([]);
    const deps = {
      ...makeDeps(actor(GuildRole.ADMIN)),
      battleSessions: { listByWeek },
    } as never as CommandDeps;

    await thongBaoCommand.execute(INTERACTION, deps);

    expect(listByWeek).toHaveBeenCalledWith(GUILD);
  });

  // The router turns the 409 into a private reply carrying the sentence.
  it('bang chưa nối Discord thì từ chối nêu tên bang, không đăng', async () => {
    await expect(
      thongBaoCommand.execute(
        INTERACTION,
        makeDeps(actor(GuildRole.ADMIN), guildDiscordConfig({}, null)),
      ),
    ).rejects.toThrow('Mèo Mập Giang Hồ chưa nối Discord');
  });

  it('thành viên thường bị từ chối, và chỉ mình họ thấy', async () => {
    const reply = await thongBaoCommand.execute(
      INTERACTION,
      makeDeps(actor(GuildRole.MEMBER)),
    );

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toBe(NOT_GRANTED);
  });

  it('Discord ID chưa gán nhân vật nào thì nói rõ', async () => {
    const reply = await thongBaoCommand.execute(INTERACTION, makeDeps(null));

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('chưa được gán nhân vật');
  });

  it('không đọc lịch khi người gọi không đủ quyền', async () => {
    const listByWeek = jest.fn().mockResolvedValue([]);
    const deps = {
      ...makeDeps(actor(GuildRole.MEMBER)),
      battleSessions: { listByWeek },
    } as unknown as CommandDeps;

    await thongBaoCommand.execute(INTERACTION, deps);

    expect(listByWeek).not.toHaveBeenCalled();
  });
});
