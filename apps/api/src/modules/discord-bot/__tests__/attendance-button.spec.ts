import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  AuditResult,
  Capability,
  GrantableCommand,
  GuildRole,
} from '@guild/shared/enums';
import { can } from '@guild/shared/lib';

import { TOKEN_TYPE } from '../../../common';
import {
  handleAttendanceButton,
  NOT_LINKED,
  type AttendanceButtonOutcome,
} from '../attendance-board';
import { ATTENDANCE_ON_BEHALF_ACTION } from '../bot-audit';
import type { CommandDeps, MessagePayload } from '../commands/command.types';
import { INTERACTION_RESPONSE_TYPE, MESSAGE_FLAG } from '../discord.constants';
import { InteractionRouter } from '../interaction-router';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

const PRESS = {
  type: 3 as const,
  application_id: '777',
  token: 'interaction-token',
  data: { custom_id: 'dd:session-1:meo-beo-k7ma3x:1' },
  member: { user: { id: '111' } },
};

/** One battle day, so a board comes back carrying buttons rather than "chưa có ngày đánh nào". */
const SESSION = {
  id: 'session-1',
  label: 'Thứ 5 · 20:30',
  dateTime: '2026-09-03T13:30:00.000Z',
  isAttendanceClosed: false,
  canReopenAttendance: false,
  isGuildWar: false,
  opponent: null,
};

/**
 * Build deps whose `mark` is observable.
 * @param options.mark - The stub standing in for AttendanceService.mark
 * @param options.resolve - What ActorResolver.resolve returns; defaults to the presser themselves
 * @param options.sessions - What listByWeek returns; defaults to the one day above
 * @returns Stubbed deps
 */
function makeDeps(options: {
  mark: jest.Mock;
  resolve?: jest.Mock;
  sessions?: unknown[];
  /** The Guild the pressed button's character belongs to; defaults to the presser's. */
  characterGuildId?: string;
  /** The audit log stub; a fresh one when not given. */
  record?: jest.Mock;
}): CommandDeps {
  return {
    audit: {
      record: options.record ?? jest.fn().mockResolvedValue(undefined),
    },
    actors: {
      resolve:
        options.resolve ??
        jest.fn().mockResolvedValue({
          actor: {
            sub: '111',
            role: GuildRole.MEMBER,
            type: TOKEN_TYPE.access,
            capabilities: [],
            grantedCommands: [],
          },
          guildId: GUILD,
          character: {
            guildId: GUILD,
            id: 'meo-beo-k7ma3x',
            name: 'Mèo Béo',
            discordId: '111',
          },
        }),
    },
    characters: {
      findById: jest.fn().mockResolvedValue({
        id: 'meo-beo-k7ma3x',
        name: 'Mèo Béo',
        discordId: '222',
        guildId: options.characterGuildId ?? GUILD,
      }),
    },
    channels: {
      config: jest.fn((guildId: string) =>
        Promise.resolve({ guildName: `Bang ${guildId}` }),
      ),
    },
    battleSessions: {
      listByWeek: jest.fn().mockResolvedValue(options.sessions ?? [SESSION]),
    },
    attendance: {
      getRecordsForSessions: jest.fn().mockResolvedValue([]),
      mark: options.mark,
    },
  } as never;
}

/**
 * The board an outcome carries.
 * @param outcome - What the press produced
 * @returns The board body
 * @throws Error when the press was refused, which reads better than a type assertion failing later
 */
function boardOf(outcome: AttendanceButtonOutcome): MessagePayload {
  if (outcome.kind !== 'board') {
    throw new Error(`Nút bị từ chối: ${outcome.message}`);
  }

  return outcome.body;
}

describe('bấm nút điểm danh', () => {
  it('ghi đúng nhân vật, ngày và câu trả lời trong custom_id', async () => {
    const mark = jest.fn().mockResolvedValue(undefined);

    await handleAttendanceButton(PRESS, makeDeps({ mark }));

    expect(mark).toHaveBeenCalledWith(
      GUILD,
      {
        characterId: 'meo-beo-k7ma3x',
        sessionId: 'session-1',
        isPresent: true,
      },
      expect.objectContaining({ sub: '111' }),
    );
  });

  it('ghi trong bang của người bấm, không phải bang nào đọc từ nút', async () => {
    const mark = jest.fn().mockResolvedValue(undefined);
    const resolve = jest.fn().mockResolvedValue({
      actor: {
        sub: '111',
        role: GuildRole.MEMBER,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      character: { guildId: 'lon-ton', id: 'meo-beo-k7ma3x', name: 'Mèo Béo' },
      guildId: 'lon-ton',
    });

    await handleAttendanceButton(PRESS, makeDeps({ mark, resolve }));

    expect(mark).toHaveBeenCalledWith(
      'lon-ton',
      expect.anything(),
      expect.anything(),
    );
  });

  it('Admin bấm nút của bang khác thì ghi trong bang của nhân vật trên nút', async () => {
    const mark = jest.fn().mockResolvedValue(undefined);
    const resolve = jest.fn().mockResolvedValue({
      actor: {
        sub: '111',
        role: GuildRole.ADMIN,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      character: null,
      guildId: GUILD,
    });

    await handleAttendanceButton(
      PRESS,
      makeDeps({ mark, resolve, characterGuildId: 'lon-ton' }),
    );

    expect(mark).toHaveBeenCalledWith(
      'lon-ton',
      expect.anything(),
      expect.anything(),
    );
  });

  it('người không phải Admin bấm nút của bang khác thì vẫn ghi trong bang của mình', async () => {
    const mark = jest.fn().mockResolvedValue(undefined);

    await handleAttendanceButton(
      PRESS,
      makeDeps({ mark, characterGuildId: 'lon-ton' }),
    );

    expect(mark).toHaveBeenCalledWith(
      GUILD,
      expect.anything(),
      expect.anything(),
    );
  });

  it('ghi xong thì vẽ lại bảng', async () => {
    const outcome = await handleAttendanceButton(
      PRESS,
      makeDeps({ mark: jest.fn().mockResolvedValue(undefined) }),
    );

    expect(boardOf(outcome).content).toContain('Mèo Béo');
  });

  it('bảng vẽ lại ghi tên bang', async () => {
    const outcome = await handleAttendanceButton(
      PRESS,
      makeDeps({ mark: jest.fn().mockResolvedValue(undefined) }),
    );

    expect(boardOf(outcome).content).toContain(`Bang ${GUILD}`);
  });

  it('Admin bấm hộ người bang khác: tiêu đề ghi bang của lịch đang hiện', async () => {
    const resolve = jest.fn().mockResolvedValue({
      actor: {
        sub: '111',
        role: GuildRole.ADMIN,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      character: null,
      guildId: GUILD,
    });

    const outcome = await handleAttendanceButton(
      PRESS,
      makeDeps({
        mark: jest.fn().mockResolvedValue(undefined),
        resolve,
        characterGuildId: 'lon-ton',
      }),
    );

    expect(boardOf(outcome).content).toContain('Bang lon-ton');
    expect(boardOf(outcome).content).not.toContain(`Bang ${GUILD}`);
  });

  it('bảng công khai vẽ lại vẫn nói ai được bấm', async () => {
    const outcome = await handleAttendanceButton(
      PRESS,
      makeDeps({ mark: jest.fn().mockResolvedValue(undefined) }),
    );

    expect(boardOf(outcome).content).toContain('Chỉ <@222> và admin bấm được');
  });

  it('bảng riêng vẽ lại thì không kèm dòng đó', async () => {
    // An ephemeral board is visible to one person, and that person is obviously allowed to press.
    const press = { ...PRESS, message: { flags: MESSAGE_FLAG.ephemeral } };

    const outcome = await handleAttendanceButton(
      press,
      makeDeps({ mark: jest.fn().mockResolvedValue(undefined) }),
    );

    expect(boardOf(outcome).content).not.toContain('Chỉ <@222>');
  });

  it('tuần chưa có ngày đánh thì không nói về nút nào cả', async () => {
    // The board carries no button at this point, so "only ... can press these buttons" means
    // nothing.
    const outcome = await handleAttendanceButton(
      PRESS,
      makeDeps({ mark: jest.fn().mockResolvedValue(undefined), sessions: [] }),
    );

    expect(boardOf(outcome).content).not.toContain('bấm được các nút này');
  });

  it('custom_id lạ thì nói ra thay vì im lặng', async () => {
    const press = { ...PRESS, data: { custom_id: 'khong-phai-cua-toi' } };

    const outcome = await handleAttendanceButton(
      press,
      makeDeps({ mark: jest.fn() }),
    );

    expect(outcome).toEqual({
      kind: 'refusal',
      message:
        'Nút này không còn dùng được. Gõ lại /diem-danh để lấy bảng mới.',
    });
  });
});

describe('người ngoài bấm nút trên bảng công khai', () => {
  /**
   * A router wired to the given deps, with the config and Discord clients stubbed away.
   * @param deps - Stubbed services
   * @returns The router under test
   */
  function routerOf(deps: CommandDeps): InteractionRouter {
    return new InteractionRouter(
      deps.attendance,
      deps.battleSessions,
      deps.characters,
      deps.actors,
      { get: jest.fn().mockReturnValue('') } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { record: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );
  }

  it('chưa gán nhân vật thì nhận tin riêng, không ghi đè bảng', async () => {
    // Updating the message here would wipe the channel's public board.
    const deps = makeDeps({
      mark: jest.fn(),
      resolve: jest.fn().mockResolvedValue(null),
    });

    const reply = await routerOf(deps).route(PRESS);

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
    });
  });

  it('không phải nhân vật của mình thì cũng vậy', async () => {
    const deps = makeDeps({
      mark: jest
        .fn()
        .mockRejectedValue(
          new ForbiddenException(
            'Bạn chỉ điểm danh được cho nhân vật của mình.',
          ),
        ),
    });

    const reply = await routerOf(deps).route(PRESS);

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: {
        content: 'Bạn chỉ điểm danh được cho nhân vật của mình.',
        flags: MESSAGE_FLAG.ephemeral,
      },
    });
  });
});

describe('lỗi từ AttendanceService', () => {
  it('thành một câu tiếng Việt trong Discord, không phải mã lỗi', async () => {
    // Any status other than 200 makes Discord show "the application did not respond".
    const deps = makeDeps({
      mark: jest
        .fn()
        .mockRejectedValue(
          new ConflictException('Đã quá hạn điểm danh ngày này.'),
        ),
    });
    const router = new InteractionRouter(
      deps.attendance,
      deps.battleSessions,
      deps.characters,
      deps.actors,
      { get: jest.fn().mockReturnValue('') } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { record: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );

    const reply = await router.route(PRESS);

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: {
        content: 'Đã quá hạn điểm danh ngày này.',
        flags: MESSAGE_FLAG.ephemeral,
      },
    });
  });
});

describe('Member bấm nút của người khác', () => {
  it('bị từ chối bằng một câu, và ghi một dòng DENIED vào nhật ký', async () => {
    const mark = jest
      .fn()
      .mockRejectedValue(
        new ForbiddenException('Bạn chỉ điểm danh được cho nhân vật của mình.'),
      );
    const resolve = jest.fn().mockResolvedValue({
      actor: {
        sub: '111',
        role: GuildRole.MEMBER,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      guildId: GUILD,
      character: {
        guildId: GUILD,
        id: 'nguoi-bam',
        name: 'Người bấm',
        discordId: '111',
      },
    });
    const record = jest.fn().mockResolvedValue(undefined);
    const deps = makeDeps({ mark, resolve });
    const router = new InteractionRouter(
      deps.attendance,
      deps.battleSessions,
      deps.characters,
      deps.actors,
      { get: jest.fn().mockReturnValue('') } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { record } as never,
      {} as never,
    );

    const reply = await router.route(PRESS);

    expect(reply).toMatchObject({
      data: { content: 'Bạn chỉ điểm danh được cho nhân vật của mình.' },
    });
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ATTENDANCE_ON_BEHALF_ACTION,
        result: AuditResult.DENIED,
        guildId: GUILD,
        targetId: 'meo-beo-k7ma3x',
        payload: { sessionId: 'session-1', isPresent: true },
      }),
    );
  });
});

describe('handleAttendanceButton - điểm danh hộ bằng Grant command', () => {
  /**
   * Press a button as a Manager holding the given Grants, and read the actor `mark` received.
   * @param grants - Grants the resolver reports for the Manager
   * @param ownCharacterId - The Manager's own character; the button is for 'meo-beo-k7ma3x'
   * @returns The actor passed to `AttendanceService.mark`
   */
  async function markedBy(
    grants: {
      capabilities?: Capability[];
      grantedCommands?: GrantableCommand[];
    },
    ownCharacterId = 'quan-ly-1',
  ) {
    const mark = jest.fn().mockResolvedValue({});
    const resolve = jest.fn().mockResolvedValue({
      actor: {
        sub: '111',
        role: GuildRole.MANAGER,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
        ...grants,
      },
      guildId: GUILD,
      character: {
        guildId: GUILD,
        id: ownCharacterId,
        name: 'Quản',
        discordId: '111',
      },
    });

    await handleAttendanceButton(PRESS, makeDeps({ mark, resolve }));

    return (
      mark.mock.calls[0] as [unknown, unknown, Parameters<typeof can>[0]]
    )[2];
  }

  it('Quản lý có /diem-danh-ho bấm hộ được mà không cần Capability điểm danh', async () => {
    const actor = await markedBy({
      grantedCommands: [GrantableCommand.DIEM_DANH_HO],
    });

    expect(can(actor, Capability.ATTENDANCE)).toBe(true);
  });

  it('bấm nút của chính mình thì không được nâng: hạn chót vẫn áp dụng như Member', async () => {
    const actor = await markedBy(
      { grantedCommands: [GrantableCommand.DIEM_DANH_HO] },
      'meo-beo-k7ma3x',
    );

    expect(can(actor, Capability.ATTENDANCE)).toBe(false);
  });

  it('chỉ nâng đúng việc điểm danh hộ, không mở Capability nào khác', async () => {
    const actor = await markedBy({
      grantedCommands: [GrantableCommand.DIEM_DANH_HO],
    });

    expect(
      Object.values(Capability).filter((capability) => can(actor, capability)),
    ).toEqual([Capability.ATTENDANCE]);
  });

  it('Quản lý có command khác hay chưa có Grant thì không được nâng', async () => {
    for (const grants of [
      {},
      { grantedCommands: [GrantableCommand.THONG_BAO] },
    ]) {
      expect(can(await markedBy(grants), Capability.ATTENDANCE)).toBe(false);
    }
  });

  it('Capability điểm danh một mình vẫn bấm hộ được, như trên web', async () => {
    const actor = await markedBy({ capabilities: [Capability.ATTENDANCE] });

    expect(can(actor, Capability.ATTENDANCE)).toBe(true);
  });
});

describe('nhật ký điểm danh hộ ghi đúng bang đang thao tác', () => {
  /** An Admin whose active Guild is GUILD, pressing a button for a character of 'lon-ton'. */
  function adminResolve() {
    return jest.fn().mockResolvedValue({
      actor: {
        sub: '111',
        role: GuildRole.ADMIN,
        type: TOKEN_TYPE.access,
        capabilities: [],
        grantedCommands: [],
      },
      character: null,
      guildId: GUILD,
    });
  }

  it('Admin điểm danh hộ người bang khác: dòng SUCCESS ghi ở bang của người được điểm danh', async () => {
    const record = jest.fn().mockResolvedValue(undefined);
    const deps = makeDeps({
      mark: jest.fn().mockResolvedValue(undefined),
      resolve: adminResolve(),
      characterGuildId: 'lon-ton',
      record,
    });

    await handleAttendanceButton(PRESS, deps);

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ATTENDANCE_ON_BEHALF_ACTION,
        result: AuditResult.SUCCESS,
        guildId: 'lon-ton',
      }),
    );
  });

  it('Admin bị từ chối điểm danh hộ người bang khác: dòng DENIED cũng ghi ở bang đang thao tác', async () => {
    const record = jest.fn().mockResolvedValue(undefined);
    const deps = makeDeps({
      mark: jest
        .fn()
        .mockRejectedValue(new ForbiddenException('Không đủ quyền.')),
      resolve: adminResolve(),
      characterGuildId: 'lon-ton',
      record,
    });

    await expect(handleAttendanceButton(PRESS, deps)).rejects.toThrow(
      'Không đủ quyền.',
    );

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ATTENDANCE_ON_BEHALF_ACTION,
        result: AuditResult.DENIED,
        guildId: 'lon-ton',
      }),
    );
  });
});
