import { NOT_GRANTED } from '../require-command';
import { Logger } from '@nestjs/common';
import { GuildClass, GuildRole } from '@guild/shared/enums';
import type { GuildDiscordConfig } from '@guild/shared/schemas';

import { TOKEN_TYPE } from '../../../common';
import { chaoMungCommand } from '../commands/chao-mung.command';
import type { CommandDeps } from '../commands/command.types';
import {
  COMMAND_OPTION_TYPE,
  INTERACTION_RESPONSE_TYPE,
  MESSAGE_FLAG,
} from '../discord.constants';
import { channelsOver, guildDiscordConfig } from './guild-discord.fixture';

const NEW_MEMBER_ID = '555666777';
const TOAI_MONG_CHANNEL_ID = '444555666777888999';
const THIET_Y_CHANNEL_ID = '555666777888999000';
const BANG_CHIEN_ID = '111222333444555666';
const NGHICH_THUY_HAN_ID = '222333444555666777';
const KHAM_ACC_ID = '333444555666777888';

/** The caller's Guild with the three welcome channels picked. */
const WELCOME_CONFIG = withClassChannels(
  guildDiscordConfig({
    BANG_CHIEN: BANG_CHIEN_ID,
    NGHICH_THUY_HAN: NGHICH_THUY_HAN_ID,
    KHAM_ACC: KHAM_ACC_ID,
  }),
  { TOAI_MONG: TOAI_MONG_CHANNEL_ID, THIET_Y: THIET_Y_CHANNEL_ID },
);

/** Two class roles, the ones the sect line is worked out from. */
const CLASS_OF_ROLE = new Map([
  ['role-toai-mong', GuildClass.TOAI_MONG],
  ['role-thiet-y', GuildClass.THIET_Y],
]);

/**
 * @param config - A Guild's configuration
 * @param picked - The class channels to set on it
 * @returns A copy with those class channels picked
 */
function withClassChannels(
  config: GuildDiscordConfig,
  picked: Partial<GuildDiscordConfig['classChannels']>,
): GuildDiscordConfig {
  return { ...config, classChannels: { ...config.classChannels, ...picked } };
}

const INTERACTION = {
  type: 2 as const,
  channel_id: '424242',
  application_id: '777',
  token: 'interaction-token',
  data: {
    name: 'chao-mung',
    options: [{ name: 'nguoi', value: NEW_MEMBER_ID }],
  },
  member: { user: { id: '111' } },
};

/**
 * The invocation with what Discord resolved about the welcomed person.
 * @param options.roles - Roles they hold in the server
 * @param options.bot - Whether the account is a bot
 * @param options.isInServer - False when Discord sends no member for them
 * @returns The interaction
 */
function withMember({
  roles = [] as string[],
  bot = false,
  isInServer = true,
}) {
  return {
    ...INTERACTION,
    data: {
      ...INTERACTION.data,
      resolved: {
        users: { [NEW_MEMBER_ID]: { bot } },
        ...(isInServer ? { members: { [NEW_MEMBER_ID]: { roles } } } : {}),
      },
    },
  };
}

/**
 * Build deps around one resolved actor.
 * @param resolved - What ActorResolver.resolve returns
 * @param discord - The caller's Guild's configuration
 * @param profile - The welcomed person's Character row, null when they have none yet
 * @returns Stubbed deps whose Guild has the three channels picked
 */
function makeDeps(
  resolved: unknown,
  discord: GuildDiscordConfig = WELCOME_CONFIG,
  profile: { guildId: string; guildClass?: GuildClass } | null = null,
): CommandDeps & { guildConfig: jest.Mock; resolveActor: jest.Mock } {
  const { channels, discordConfig } = channelsOver(discord, CLASS_OF_ROLE);
  const resolveActor = jest.fn().mockResolvedValue(resolved);

  return {
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    actors: { resolve: resolveActor },
    characters: {
      findByDiscordId: jest
        .fn()
        .mockResolvedValue(profile && memberRow(profile)),
    },
    channels,
    guildConfig: discordConfig,
    resolveActor,
    links: { webOrigin: 'https://mmgh-nth.vercel.app' },
  } as never;
}

/**
 * A whole Character row around the two columns the welcome reads, so the codec accepts it.
 * @param profile - Guild and class of the welcomed person
 * @returns The row `findByDiscordId` answers with
 */
function memberRow(profile: { guildId: string; guildClass?: GuildClass }) {
  return {
    id: 'meo-moi-k7ma3x',
    name: 'Mèo Mới',
    guildClass: GuildClass.TOAI_MONG,
    discordId: '222',
    discordUsername: null,
    discordAvatar: null,
    lastLoginAt: null,
    role: GuildRole.MEMBER,
    capabilities: [],
    grantedCommands: [],
    ...profile,
  };
}

/**
 * A resolved actor carrying the given role.
 * @param role - Guild role the caller signs in with
 * @returns The shape ActorResolver.resolve returns
 */
function actor(role: GuildRole): unknown {
  return {
    actor: { sub: '111', role, type: TOKEN_TYPE.access },
    guildId: 'lon-ton',
    character: {
      guildId: 'lon-ton',
      id: 'meo-beo-k7ma3x',
      name: 'Mèo Béo',
      discordId: '111',
    },
  };
}

describe('/chao-mung', () => {
  it('admin đăng được lời chào công khai đủ bốn channel', async () => {
    const reply = await chaoMungCommand.execute(
      withMember({}),
      makeDeps(actor(GuildRole.ADMIN), WELCOME_CONFIG, {
        guildId: 'lon-ton',
        guildClass: GuildClass.TOAI_MONG,
      }),
    );

    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.channelMessageWithSource);
    expect(reply.data.flags).toBeUndefined();
    expect(reply.data.content).toBe(
      `Chào mừng <@${NEW_MEMBER_ID}> gia nhập bang!\n` +
        '- Chat bang ở đây nha\n' +
        `- Các thông báo thì ở <#${BANG_CHIEN_ID}> , <#${NGHICH_THUY_HAN_ID}>\n` +
        `- Chat lưu phái <#${TOAI_MONG_CHANNEL_ID}>\n` +
        `- Bây giờ ông vào <#${KHAM_ACC_ID}> để up gear nhé`,
    );
  });

  it.each([
    [
      'có hồ sơ thì theo hồ sơ',
      { guildId: 'giang-ho' },
      ['role-lon-ton'],
      'giang-ho',
    ],
    [
      'chưa có hồ sơ, đúng một role bang thì theo role',
      null,
      ['role-giang-ho', 'role-khac'],
      'giang-ho',
    ],
    [
      'chưa có hồ sơ, không có role bang thì theo bang của Admin',
      null,
      ['role-khac'],
      'lon-ton',
    ],
    [
      'chưa có hồ sơ, có hai role bang thì theo bang của Admin',
      null,
      ['role-giang-ho', 'role-lon-ton'],
      'lon-ton',
    ],
  ])('Admin: %s', async (_name, profile, roles, expected) => {
    const deps = makeDeps(actor(GuildRole.ADMIN), WELCOME_CONFIG, profile);

    await chaoMungCommand.execute(withMember({ roles }), deps);

    expect(deps.guildConfig).toHaveBeenCalledWith(expected);
  });

  it('người không phải admin luôn dùng bang của mình, dù hồ sơ và role người mới ở bang khác', async () => {
    const deps = makeDeps(actor(GuildRole.GUILD_LEADER), WELCOME_CONFIG, {
      guildId: 'giang-ho',
    });

    await chaoMungCommand.execute(
      withMember({ roles: ['role-giang-ho'] }),
      deps,
    );

    expect(deps.guildConfig).toHaveBeenCalledWith('lon-ton');
    expect(deps.guildConfig).not.toHaveBeenCalledWith('giang-ho');
  });

  it.each([
    ['một role phái, chưa có hồ sơ', ['role-toai-mong'], null],
    [
      'role phái khác lưu phái trong hồ sơ thì role thắng',
      ['role-toai-mong'],
      GuildClass.THIET_Y,
    ],
    [
      'nhiều role phái thì theo hồ sơ',
      ['role-toai-mong', 'role-thiet-y'],
      GuildClass.TOAI_MONG,
    ],
    ['không có role phái thì theo hồ sơ', [], GuildClass.TOAI_MONG],
  ])('lưu phái: %s', async (_name, roles, guildClass) => {
    const profile = guildClass ? { guildId: 'lon-ton', guildClass } : null;

    const reply = await chaoMungCommand.execute(
      withMember({ roles }),
      makeDeps(actor(GuildRole.GUILD_LEADER), WELCOME_CONFIG, profile),
    );

    expect(reply.data.content).toContain(
      `- Chat lưu phái <#${TOAI_MONG_CHANNEL_ID}>\n`,
    );
  });

  it.each([
    [
      'nhiều role phái và không có hồ sơ',
      ['role-toai-mong', 'role-thiet-y'],
      WELCOME_CONFIG,
    ],
    ['không role phái và không hồ sơ', ['role-khac'], WELCOME_CONFIG],
    [
      'biết lưu phái nhưng bang chưa chọn kênh',
      ['role-toai-mong'],
      withClassChannels(WELCOME_CONFIG, { TOAI_MONG: null }),
    ],
  ])(
    '%s: vẫn đăng lời chào, chỉ thiếu dòng lưu phái',
    async (_name, roles, discord) => {
      const reply = await chaoMungCommand.execute(
        withMember({ roles }),
        makeDeps(actor(GuildRole.ADMIN), discord),
      );

      expect(reply.data.flags).toBeUndefined();
      expect(reply.data.content).toBe(
        `Chào mừng <@${NEW_MEMBER_ID}> gia nhập bang!\n` +
          '- Chat bang ở đây nha\n' +
          `- Các thông báo thì ở <#${BANG_CHIEN_ID}> , <#${NGHICH_THUY_HAN_ID}>\n` +
          `- Bây giờ ông vào <#${KHAM_ACC_ID}> để up gear nhé`,
      );
    },
  );

  it('Admin chào người của bang kia: kênh phái lấy đúng bang đó', async () => {
    const otherChannelId = '666777888999000111';
    const deps = makeDeps(actor(GuildRole.ADMIN), WELCOME_CONFIG, {
      guildId: 'giang-ho',
      guildClass: GuildClass.TOAI_MONG,
    });
    deps.guildConfig.mockImplementation((guildId: string) =>
      Promise.resolve(
        guildId === 'giang-ho'
          ? withClassChannels(WELCOME_CONFIG, { TOAI_MONG: otherChannelId })
          : WELCOME_CONFIG,
      ),
    );

    const reply = await chaoMungCommand.execute(withMember({}), deps);

    expect(reply.data.content).toContain(
      `- Chat lưu phái <#${otherChannelId}>`,
    );
  });

  it('người được chào là bot: từ chối riêng, không đăng gì', async () => {
    const reply = await chaoMungCommand.execute(
      withMember({ bot: true }),
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.data).toEqual({
      content: `<@${NEW_MEMBER_ID}> là bot. Chọn một thành viên.`,
      flags: MESSAGE_FLAG.ephemeral,
    });
  });

  it('người được chào không còn trong server: từ chối riêng, không đăng gì', async () => {
    const reply = await chaoMungCommand.execute(
      withMember({ isInServer: false }),
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.data).toEqual({
      content:
        'Người này không còn trong server. Chọn một người đang ở trong server.',
      flags: MESSAGE_FLAG.ephemeral,
    });
  });

  it('bang chưa chọn một kênh thì từ chối nêu tên bang và tên kênh', async () => {
    await expect(
      chaoMungCommand.execute(
        withMember({}),
        makeDeps(
          actor(GuildRole.ADMIN),
          guildDiscordConfig({
            BANG_CHIEN: BANG_CHIEN_ID,
            KHAM_ACC: KHAM_ACC_ID,
          }),
        ),
      ),
    ).rejects.toThrow('Mèo Mập Giang Hồ chưa chọn kênh "Nghịch Thuỷ Hàn"');
  });

  it('chỉ cho phép ping đúng người mới', async () => {
    // The welcome is a public message; declaring an empty allow list makes an @everyone slipping
    // through impossible.
    const reply = await chaoMungCommand.execute(
      withMember({}),
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.data.allowed_mentions).toEqual({ users: [NEW_MEMBER_ID] });
  });

  it('bang chúng bị từ chối riêng tư, không đăng gì vào kênh', async () => {
    const reply = await chaoMungCommand.execute(
      withMember({}),
      makeDeps(actor(GuildRole.MEMBER)),
    );

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toBe(NOT_GRANTED);
  });

  it('người gọi chưa được gán nhân vật thì nhận NOT_LINKED', async () => {
    const reply = await chaoMungCommand.execute(withMember({}), makeDeps(null));

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('chưa được gán nhân vật');
  });

  it('thiếu nguoi: từ chối riêng nêu đúng mục, ghi log', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const reply = await chaoMungCommand.execute(
      { ...INTERACTION, data: { ...INTERACTION.data, options: [] } },
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.data).toEqual({
      content:
        'Thiếu hoặc sai mục "nguoi" của /chao-mung. Tải lại Discord (Ctrl+R) rồi gõ lại lệnh; vẫn lỗi thì báo Admin.',
      flags: MESSAGE_FLAG.ephemeral,
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('nguoi'));
    warn.mockRestore();
  });

  it('chỉ khai báo option nguoi, bắt buộc, đúng kiểu Discord', () => {
    const options = chaoMungCommand.definition.options ?? [];

    expect(
      options.map(({ name, type, required }) => ({ name, type, required })),
    ).toEqual([
      {
        name: 'nguoi',
        type: COMMAND_OPTION_TYPE.user,
        required: true,
      },
    ]);

    for (const option of options) {
      expect(option.description.length).toBeGreaterThan(0);
    }
  });
});
