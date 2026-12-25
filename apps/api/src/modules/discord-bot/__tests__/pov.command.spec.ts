import { Capability, GuildRole } from '@guild/shared/enums';

import { TOKEN_TYPE } from '../../../common';
import type { CommandDeps } from '../commands/command.types';
import { povCommand } from '../commands/pov.command';
import { MESSAGE_FLAG } from '../discord.constants';
import type {
  ApplicationCommandInteraction,
  AutocompleteInteraction,
} from '../interaction.schema';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

const RESOLVED = {
  actor: {
    sub: '111',
    role: GuildRole.MANAGER,
    type: TOKEN_TYPE.access,
    capabilities: [Capability.POV],
    grantedCommands: [],
  },
  character: { guildId: GUILD, id: 'meo-beo-k7ma3x' },
  guildId: GUILD,
};

/**
 * A `/pov` invocation.
 * @param tran - Value of the `tran` option, omitted when null
 * @param link - Value of the `link` option
 * @returns The interaction
 */
function invoke(
  tran: string | null,
  link = 'https://youtu.be/abc',
): ApplicationCommandInteraction {
  return {
    type: 2,
    channel_id: '424242',
    application_id: '777',
    token: 'interaction-token',
    data: {
      name: 'pov',
      options: [
        ...(tran === null ? [] : [{ name: 'tran', value: tran }]),
        { name: 'link', value: link },
      ],
    },
    member: { user: { id: '111' } },
  };
}

/**
 * Deps around the two services `/pov` reaches.
 * @param options.resolved - What `ActorResolver.resolve` returns
 * @param options.outcome - What `submitAndPost` returns
 * @returns The deps and the stubs a test inspects
 */
function makeDeps(options: { resolved?: unknown; outcome?: unknown }): {
  deps: CommandDeps;
  submitAndPost: jest.Mock;
  recentMatches: jest.Mock;
} {
  const submitAndPost = jest.fn().mockResolvedValue(options.outcome);
  const recentMatches = jest.fn().mockResolvedValue([]);
  const deps = {
    actors: { resolve: jest.fn().mockResolvedValue(options.resolved) },
    povAnnouncer: { submitAndPost },
    povs: { recentMatches },
  } as never;

  return { deps, submitAndPost, recentMatches };
}

describe('/pov autocomplete', () => {
  const typing = (value: string): AutocompleteInteraction => ({
    type: 4,
    data: {
      name: 'pov',
      options: [{ name: 'tran', value, focused: true }],
    },
    member: { user: { id: '111' } },
  });

  it('lọc theo chữ đang gõ và mã hoá sessionId với matchIndex vào value', async () => {
    const { deps, recentMatches } = makeDeps({ resolved: RESOLVED });
    recentMatches.mockResolvedValue([
      { sessionId: 'gw-2026-12-13', matchIndex: 2, label: 'GW 13/12 · trận 2' },
    ]);

    const reply = await povCommand.autocomplete!(typing('13/12'), deps);

    expect(recentMatches).toHaveBeenCalledWith(GUILD, '13/12');
    expect(reply).toEqual({
      type: 8,
      data: {
        choices: [{ name: 'GW 13/12 · trận 2', value: 'gw-2026-12-13:2' }],
      },
    });
  });

  it('người bot không biết thì không có gợi ý nào, không đọc lịch', async () => {
    const { deps, recentMatches } = makeDeps({ resolved: null });

    const reply = await povCommand.autocomplete!(typing('13'), deps);

    expect(recentMatches).not.toHaveBeenCalled();
    expect(reply).toEqual({ type: 8, data: { choices: [] } });
  });

  it('truyền chuỗi rỗng khi chưa gõ gì', async () => {
    const { deps, recentMatches } = makeDeps({ resolved: RESOLVED });

    await povCommand.autocomplete!(typing(''), deps);

    expect(recentMatches).toHaveBeenCalledWith(GUILD, '');
  });

  it('trả đúng những gì service đưa, tối đa 25 là việc của service', async () => {
    const { deps, recentMatches } = makeDeps({ resolved: RESOLVED });
    recentMatches.mockResolvedValue(
      Array.from({ length: 25 }, (_, index) => ({
        sessionId: `s${index}`,
        matchIndex: 1,
        label: `GW ${index}`,
      })),
    );

    const reply = await povCommand.autocomplete!(typing(''), deps);

    expect(reply.data.choices).toHaveLength(25);
  });
});

describe('/pov execute', () => {
  it('nộp qua submitAndPost và báo Đã nộp, riêng tư', async () => {
    const { deps, submitAndPost } = makeDeps({
      resolved: RESOLVED,
      outcome: { posted: true },
    });

    const reply = await povCommand.execute(invoke('gw-2026-12-13:2'), deps);

    expect(submitAndPost).toHaveBeenCalledWith(
      GUILD,
      {
        memberId: 'meo-beo-k7ma3x',
        role: GuildRole.MANAGER,
        capabilities: [Capability.POV],
      },
      {
        sessionId: 'gw-2026-12-13',
        matchIndex: 2,
        url: 'https://youtu.be/abc',
      },
    );
    expect(reply.data.content).toBe('Đã nộp');
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
  });

  it('báo lý do khi chưa đăng được tin', async () => {
    const { deps } = makeDeps({
      resolved: RESOLVED,
      outcome: { posted: false, reason: 'NO_CHANNEL' },
    });

    const reply = await povCommand.execute(invoke('gw-2026-12-13:2'), deps);

    expect(reply.data.content).toMatch(/^Đã nộp, nhưng chưa đăng được tin: .+/);
  });

  it.each([
    ['không có dấu hai chấm', 'gw-2026-12-13'],
    ['matchIndex không phải số', 'gw-2026-12-13:x'],
    ['thiếu sessionId', ':2'],
  ])('từ chối giá trị tran %s mà không nộp', async (_label, tran) => {
    const { deps, submitAndPost } = makeDeps({
      resolved: RESOLVED,
      outcome: { posted: true },
    });

    const reply = await povCommand.execute(invoke(tran), deps);

    expect(reply.data.content).toContain('Trận không hợp lệ');
    expect(submitAndPost).not.toHaveBeenCalled();
  });

  it('từ chối link không phải http(s)', async () => {
    const { deps, submitAndPost } = makeDeps({
      resolved: RESOLVED,
      outcome: { posted: true },
    });

    const reply = await povCommand.execute(
      invoke('gw-2026-12-13:2', 'javascript:alert(1)'),
      deps,
    );

    expect(reply.data).toEqual({
      content: 'Link không hợp lệ. Dán một link bắt đầu bằng http hoặc https.',
      flags: MESSAGE_FLAG.ephemeral,
    });
    expect(submitAndPost).not.toHaveBeenCalled();
  });

  it('trận không hợp lệ: nói cách chọn lại, riêng tư, không đăng', async () => {
    const { deps, submitAndPost } = makeDeps({ resolved: RESOLVED });

    const reply = await povCommand.execute(invoke('gõ bừa'), deps);

    expect(reply.data).toEqual({
      content:
        'Trận không hợp lệ. Gõ vài chữ ở mục "tran" rồi chọn một trận trong danh sách gợi ý.',
      flags: MESSAGE_FLAG.ephemeral,
    });
    expect(submitAndPost).not.toHaveBeenCalled();
  });

  it.each(['tran', 'link'])('thiếu %s: nêu đúng mục', async (missing) => {
    const { deps, submitAndPost } = makeDeps({ resolved: RESOLVED });
    const full = invoke('gw-2026-12-13:2');

    const reply = await povCommand.execute(
      {
        ...full,
        data: {
          ...full.data,
          options: full.data.options?.filter(
            (option) => option.name !== missing,
          ),
        },
      },
      deps,
    );

    expect(reply.data).toEqual({
      content: `Thiếu hoặc sai mục "${missing}" của /pov. Tải lại Discord (Ctrl+R) rồi gõ lại lệnh; vẫn lỗi thì báo Admin.`,
      flags: MESSAGE_FLAG.ephemeral,
    });
    expect(submitAndPost).not.toHaveBeenCalled();
  });

  it('nói rõ khi người gọi chưa liên kết Discord', async () => {
    const { deps, submitAndPost } = makeDeps({ resolved: null });

    const reply = await povCommand.execute(invoke('gw-2026-12-13:2'), deps);

    expect(reply.data.content).toContain('chưa được gán nhân vật');
    expect(submitAndPost).not.toHaveBeenCalled();
  });
});
