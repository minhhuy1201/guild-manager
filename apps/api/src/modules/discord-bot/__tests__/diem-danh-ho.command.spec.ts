import { GrantableCommand, GuildRole } from '@guild/shared/enums';

import { TOKEN_TYPE, type RequestActor } from '../../../common';
import type { CommandDeps } from '../commands/command.types';
import { diemDanhHoCommand } from '../commands/diem-danh-ho.command';
import { MESSAGE_FLAG } from '../discord.constants';
import { NOT_GRANTED } from '../require-command';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

const INTERACTION = {
  type: 2 as const,
  channel_id: '424242',
  application_id: '777',
  token: 'interaction-token',
  data: {
    name: 'diem-danh-ho',
    options: [{ name: 'nguoi', value: '999' }],
  },
  member: { user: { id: '111' } },
};

/** The mentioned member's row — one read now hands back everything the board needs. */
const TARGET_ROW = {
  id: 'meo-beo-k7ma3x',
  name: 'Mèo Béo',
  discordId: '999',
  role: GuildRole.MEMBER,
  guildId: GUILD,
};

/**
 * Build deps for a caller of the given role pointing at a target.
 * @param options.callerRole - Role the caller acts with
 * @param options.target - The mentioned user's row, as findByDiscordId returns it
 * @returns The deps, plus the CharactersService stub so a test can count its calls
 */
function makeDeps(options: {
  callerRole: GuildRole;
  target: unknown;
  callerGrants?: Partial<RequestActor>;
  callerCharacterId?: string;
  isAttendanceClosed?: boolean;
}): {
  deps: CommandDeps;
  characters: Record<string, jest.Mock>;
} {
  /** One battle day, so the board comes back carrying buttons. */
  const session = {
    id: 'session-1',
    label: 'Thứ 5 · 20:30',
    dateTime: '2026-09-03T13:30:00.000Z',
    isAttendanceClosed: options.isAttendanceClosed ?? false,
    canReopenAttendance: false,
    isGuildWar: false,
    opponent: null,
  };

  const characters = {
    findByDiscordId: jest.fn().mockResolvedValue(options.target),
    findById: jest.fn().mockResolvedValue(null),
  };
  const deps = {
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    actors: {
      resolve: jest.fn().mockResolvedValue({
        actor: {
          sub: '111',
          role: options.callerRole,
          type: TOKEN_TYPE.access,
          capabilities: [],
          grantedCommands: [],
          ...options.callerGrants,
        },
        guildId: GUILD,
        character: {
          guildId: GUILD,
          id: options.callerCharacterId ?? 'admin-abc123',
          name: 'Admin',
          discordId: '111',
        },
      }),
    },
    characters,
    channels: {
      config: jest.fn((guildId: string) =>
        Promise.resolve({ guildName: `Bang ${guildId}` }),
      ),
    },
    battleSessions: { listByWeek: jest.fn().mockResolvedValue([session]) },
    attendance: { getRecordsForSessions: jest.fn().mockResolvedValue([]) },
  } as never;

  return { deps, characters };
}

describe('/diem-danh-ho', () => {
  it('khai báo một option USER bắt buộc tên nguoi', () => {
    // With the option misnamed, Discord sends an array the bot cannot read and the command fails
    // silently.
    expect(diemDanhHoCommand.definition.options).toEqual([
      expect.objectContaining({ name: 'nguoi', type: 6, required: true }),
      expect.objectContaining({ name: 'bang', type: 3, required: false }),
    ]);
  });

  it('người được mention thuộc bang khác thì từ chối ngay, không dựng bảng', async () => {
    const { deps } = makeDeps({
      callerRole: GuildRole.ADMIN,
      target: { ...TARGET_ROW, guildId: 'lon-ton' },
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toContain('thuộc bang khác');
    expect(reply.data.components).toBeUndefined();
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
  });

  it('admin thấy bảng của người được mention', async () => {
    const { deps, characters } = makeDeps({
      callerRole: GuildRole.ADMIN,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toContain('Mèo Béo');
    // One read of the target, not two: `findByDiscordId` already returned the whole row.
    expect(characters.findByDiscordId).toHaveBeenCalledTimes(1);
    expect(characters.findById).not.toHaveBeenCalled();
  });

  it('tiêu đề ghi tên bang của lịch đang hiện', async () => {
    const { deps } = makeDeps({
      callerRole: GuildRole.ADMIN,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toContain(`Bang ${GUILD}`);
  });

  it('bảng hiện công khai cho cả kênh, không phải riêng người gõ lệnh', async () => {
    // An ephemeral message is visible to EXACTLY ONE person, so for the person being marked to see
    // it the reply has to be public. The ephemeral flag coming back here breaks the feature's whole
    // requirement.
    const { deps } = makeDeps({
      callerRole: GuildRole.ADMIN,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.flags).toBeUndefined();
  });

  it('nhắc tên người được điểm danh để họ nhận được thông báo', async () => {
    const { deps } = makeDeps({
      callerRole: GuildRole.ADMIN,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toContain('<@999>');
  });

  it('nói rõ ai được bấm, vì Discord không tắt nút riêng cho từng người', async () => {
    // The message carries one set of components for everyone who sees it, so the whole channel can
    // press. This line is the only thing that stops an outsider pressing before being refused.
    const { deps } = makeDeps({
      callerRole: GuildRole.ADMIN,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toContain('Chỉ <@999> và admin bấm được');
  });

  it('lời từ chối vẫn riêng tư, cả kênh không cần xem ai bị nói không', async () => {
    const { deps } = makeDeps({
      callerRole: GuildRole.MEMBER,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
  });

  it('member bị từ chối trước khi thấy bảng', async () => {
    // AttendanceService only refuses on the WRITE. The board appears before that, so this is where
    // it has to be stopped early.
    const { deps } = makeDeps({
      callerRole: GuildRole.MEMBER,
      target: TARGET_ROW,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toBe(NOT_GRANTED);
    expect(reply.data.components).toBeUndefined();
  });

  it('nói rõ khi người được mention chưa được gán nhân vật', async () => {
    const { deps } = makeDeps({ callerRole: GuildRole.ADMIN, target: null });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    expect(reply.data.content).toContain('<@999>');
    expect(reply.data.content).toContain('chưa được gán nhân vật');
  });
});

describe('/diem-danh-ho - Grant chỉ để điểm danh hộ người khác', () => {
  const GRANTED = { grantedCommands: [GrantableCommand.DIEM_DANH_HO] };

  /**
   * Whether the board the command drew offers any button.
   * @param target - Whose board it is
   * @param callerCharacterId - The caller's own character
   * @returns true when at least one attendance button is on the board
   */
  async function offersButtons(
    target: typeof TARGET_ROW,
    callerCharacterId: string,
  ): Promise<boolean> {
    const { deps } = makeDeps({
      callerRole: GuildRole.MANAGER,
      callerGrants: GRANTED,
      callerCharacterId,
      target,
      // A closed day: only someone marking on behalf of others still gets buttons for it.
      isAttendanceClosed: true,
    });

    const reply = await diemDanhHoCommand.execute(INTERACTION, deps);

    return (reply.data.components?.length ?? 0) > 0;
  }

  it('Quản lý có Grant điểm danh hộ người khác: ngày đã khoá vẫn có nút', async () => {
    expect(await offersButtons(TARGET_ROW, 'quan-ly-1')).toBe(true);
  });

  it('Quản lý có Grant tự mở bảng của chính mình: ngày đã khoá không có nút, như Member', async () => {
    expect(await offersButtons(TARGET_ROW, TARGET_ROW.id)).toBe(false);
  });
});
