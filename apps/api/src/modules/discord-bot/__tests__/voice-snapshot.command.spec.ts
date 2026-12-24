import { voiceSnapshotCommand } from '../commands/voice-snapshot.command';
import type {
  CommandDeps,
  DeferredReply,
  MessagePayload,
} from '../commands/command.types';
import {
  INTERACTION_RESPONSE_TYPE,
  MAX_EMBED_DESCRIPTION_LENGTH,
  MESSAGE_FLAG,
} from '../discord.constants';
import { NOT_LINKED } from '../attendance-board';
import {
  channelsOver,
  GUILD_ROLE_ID,
  guildDiscordConfig,
} from './guild-discord.fixture';

const INVOCATION = {
  type: 2 as const,
  channel_id: '424242',
  application_id: '777',
  token: 't',
  data: { name: 'voice-snapshot' },
  member: { user: { id: '111' } },
};

/**
 * Run the command with the given people in the channel.
 * @param names - What Discord says is in the channel
 * @param roleId - The role of the caller's Guild, null when it has none
 * @returns The acknowledgement, the final message and the channel that was read
 */
async function snapshot(
  names: string[],
  roleId: string | null = GUILD_ROLE_ID,
): Promise<{
  reply: DeferredReply;
  message: MessagePayload;
  voiceChannelNames: jest.Mock;
}> {
  const voiceChannelNames = jest.fn().mockResolvedValue(names);
  const reply = (await voiceSnapshotCommand.execute(INVOCATION, {
    actors: { resolve: jest.fn().mockResolvedValue({ guildId: 'giang-ho' }) },
    channels: channelsOver(guildDiscordConfig({}, roleId)).channels,
    rest: { voiceChannelNames },
  } as unknown as CommandDeps)) as DeferredReply;

  return { reply, message: await reply.followUp(), voiceChannelNames };
}

describe('/voice-snapshot', () => {
  it('trả mỗi tên một dòng trong khối copy được, tổng số nằm ngoài khối', async () => {
    const { message, voiceChannelNames } = await snapshot(['An', 'Mèo Béo']);

    expect(voiceChannelNames).toHaveBeenCalledWith('424242', GUILD_ROLE_ID);
    expect(message).toEqual({
      content: 'Tổng: 2 người\n```\nAn\nMèo Béo\n```',
    });
  });

  it('chỉ người gõ lệnh thấy', async () => {
    const { reply } = await snapshot(['An']);

    expect(reply.type).toBe(
      INTERACTION_RESPONSE_TYPE.deferredChannelMessageWithSource,
    );
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
  });

  it('voice trống thì nói rõ phải gõ lệnh ở đâu', async () => {
    const { message } = await snapshot([]);

    expect(message.content).toContain('Gõ lệnh ngay trong khung chat');
  });

  it('bang chưa chọn role thì chỉ chỗ cấu hình', async () => {
    await expect(snapshot(['An'], null)).rejects.toThrow('/thiet-lap');
  });

  it('người chưa liên kết nhân vật bị từ chối riêng', async () => {
    const reply = await voiceSnapshotCommand.execute(INVOCATION, {
      actors: { resolve: jest.fn().mockResolvedValue(null) },
    } as unknown as CommandDeps);

    expect(reply.data).toEqual({
      content: NOT_LINKED,
      flags: MESSAGE_FLAG.ephemeral,
    });
  });

  it('tên chứa ``` không làm vỡ khối', async () => {
    const { message } = await snapshot(['a```b', 'An']);

    expect(message.content).toBe("Tổng: 2 người\n```\na'''b\nAn\n```");
  });

  it('danh sách dài hơn một tin thì vào embed, không mất tên nào', async () => {
    const names = Array.from({ length: 99 }, (_, i) =>
      String(i).padStart(32, 'x'),
    );
    const { message } = await snapshot(names);

    expect(message.embeds?.[0]?.title).toBe('Tổng: 99 người');
    expect(message.embeds?.[0]?.description).toBe(
      `\`\`\`\n${names.join('\n')}\n\`\`\``,
    );
  });

  it('dài hơn cả embed thì báo còn bao nhiêu người, không vượt giới hạn', async () => {
    const { message } = await snapshot(
      Array.from({ length: 300 }, (_, i) => String(i).padStart(32, 'x')),
    );
    const description = message.embeds?.[0]?.description ?? '';

    expect(description.length).toBeLessThanOrEqual(
      MAX_EMBED_DESCRIPTION_LENGTH,
    );
    expect(description).toMatch(/\(còn \d+ người không hiện hết\)\n```$/);
  });
});
