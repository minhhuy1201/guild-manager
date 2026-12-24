import { NOT_GRANTED } from '../require-command';
import { GuildRole } from '@guild/shared/enums';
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
const SECT_CHANNEL_ID = '444555666777888999';
const BANG_CHIEN_ID = '111222333444555666';
const NGHICH_THUY_HAN_ID = '222333444555666777';
const KHAM_ACC_ID = '333444555666777888';

/** The caller's Guild with the three welcome channels picked. */
const WELCOME_CONFIG = guildDiscordConfig({
  BANG_CHIEN: BANG_CHIEN_ID,
  NGHICH_THUY_HAN: NGHICH_THUY_HAN_ID,
  KHAM_ACC: KHAM_ACC_ID,
});

const INTERACTION = {
  type: 2 as const,
  channel_id: '424242',
  application_id: '777',
  token: 'interaction-token',
  data: {
    name: 'chao-mung',
    options: [
      { name: 'nguoi', value: NEW_MEMBER_ID },
      { name: 'luu-phai', value: SECT_CHANNEL_ID },
    ],
  },
  member: { user: { id: '111' } },
};

/** A second Guild's channels, to tell which Guild's configuration the welcome used. */
const GIANG_HO_CONFIG = guildDiscordConfig({
  BANG_CHIEN: '900000000000000001',
  NGHICH_THUY_HAN: '900000000000000002',
  KHAM_ACC: '900000000000000003',
});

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
  profile: { guildId: string } | null = null,
): CommandDeps & { guildConfig: jest.Mock; resolveActor: jest.Mock } {
  const { channels, discordConfig } = channelsOver(discord);
  const resolveActor = jest.fn().mockResolvedValue(resolved);

  return {
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    actors: { resolve: resolveActor },
    characters: { findByDiscordId: jest.fn().mockResolvedValue(profile) },
    channels,
    guildConfig: discordConfig,
    resolveActor,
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
      INTERACTION,
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.channelMessageWithSource);
    expect(reply.data.flags).toBeUndefined();
    expect(reply.data.content).toBe(
      `Chào mừng <@${NEW_MEMBER_ID}> gia nhập bang!\n` +
        '- Chat bang ở đây nha\n' +
        `- Các thông báo thì ở <#${BANG_CHIEN_ID}> , <#${NGHICH_THUY_HAN_ID}>\n` +
        `- Chat lưu phái <#${SECT_CHANNEL_ID}>\n` +
        `- Bây giờ ông vào <#${KHAM_ACC_ID}> để up gear nhé`,
    );
  });

  it('người được chào chưa có hồ sơ thì dùng kênh của bang người gõ lệnh', async () => {
    const deps = makeDeps(actor(GuildRole.ADMIN));

    await chaoMungCommand.execute(INTERACTION, deps);

    expect(deps.guildConfig).toHaveBeenCalledWith('lon-ton');
  });

  it('admin bỏ trống bang thì dùng kênh của bang trong hồ sơ người được chào', async () => {
    const deps = makeDeps(actor(GuildRole.ADMIN), GIANG_HO_CONFIG, {
      guildId: 'giang-ho',
    });

    const reply = await chaoMungCommand.execute(INTERACTION, deps);

    expect(deps.guildConfig).toHaveBeenCalledWith('giang-ho');
    expect(reply.data.content).toContain('<#900000000000000001>');
  });

  it('người không phải admin luôn dùng bang của mình, dù hồ sơ người được chào ở bang khác', async () => {
    const deps = makeDeps(actor(GuildRole.GUILD_LEADER), WELCOME_CONFIG, {
      guildId: 'giang-ho',
    });

    await chaoMungCommand.execute(INTERACTION, deps);

    expect(deps.guildConfig).toHaveBeenCalledWith('lon-ton');
    expect(deps.guildConfig).not.toHaveBeenCalledWith('giang-ho');
  });

  it('admin chọn bang khác thì hỏi ActorResolver bang đó và dùng kênh của bang đó, kể cả khi hồ sơ người được chào ở bang còn lại', async () => {
    const deps = makeDeps(
      { ...(actor(GuildRole.ADMIN) as object), guildId: 'giang-ho' },
      GIANG_HO_CONFIG,
      { guildId: 'lon-ton' },
    );

    const reply = await chaoMungCommand.execute(
      {
        ...INTERACTION,
        data: {
          ...INTERACTION.data,
          options: [
            ...INTERACTION.data.options,
            { name: 'bang', value: 'giang-ho' },
          ],
        },
      },
      deps,
    );

    expect(deps.resolveActor).toHaveBeenCalledWith('111', 'giang-ho');
    expect(deps.guildConfig).toHaveBeenCalledWith('giang-ho');
    expect(reply.data.content).toContain('<#900000000000000001>');
    expect(reply.data.content).toContain('<#900000000000000003>');
    expect(reply.data.content).not.toContain(KHAM_ACC_ID);
  });

  it('không chọn bang thì hỏi ActorResolver với bang rỗng, rồi dùng bang của người gõ', async () => {
    const deps = makeDeps(actor(GuildRole.ADMIN));

    await chaoMungCommand.execute(INTERACTION, deps);

    expect(deps.resolveActor).toHaveBeenCalledWith('111', null);
  });

  it('người không phải admin chọn bang khác vẫn dùng bang của mình (ActorResolver bỏ qua option)', async () => {
    // ActorResolver ignores the request for a non-Admin and returns their own Guild; the command
    // must follow what it returns, never the raw option.
    const deps = makeDeps({
      ...(actor(GuildRole.ADMIN) as object),
      guildId: 'lon-ton',
    });

    await chaoMungCommand.execute(
      {
        ...INTERACTION,
        data: {
          ...INTERACTION.data,
          options: [
            ...INTERACTION.data.options,
            { name: 'bang', value: 'giang-ho' },
          ],
        },
      },
      deps,
    );

    expect(deps.guildConfig).toHaveBeenCalledWith('lon-ton');
    expect(deps.guildConfig).not.toHaveBeenCalledWith('giang-ho');
  });

  it('bang chưa chọn một kênh thì từ chối nêu tên bang và tên kênh', async () => {
    await expect(
      chaoMungCommand.execute(
        INTERACTION,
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
      INTERACTION,
      makeDeps(actor(GuildRole.ADMIN)),
    );

    expect(reply.data.allowed_mentions).toEqual({ users: [NEW_MEMBER_ID] });
  });

  it('bang chúng bị từ chối riêng tư, không đăng gì vào kênh', async () => {
    const reply = await chaoMungCommand.execute(
      INTERACTION,
      makeDeps(actor(GuildRole.MEMBER)),
    );

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toBe(NOT_GRANTED);
  });

  it('người gọi chưa được gán nhân vật thì nhận NOT_LINKED', async () => {
    const reply = await chaoMungCommand.execute(INTERACTION, makeDeps(null));

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('chưa được gán nhân vật');
  });

  it('thiếu option thì báo lỗi nêu đúng tên option', async () => {
    // Discord enforces required:true, so an empty value means the registered definition and this
    // build have drifted apart - the message has to name the option so someone knows to run
    // discord:register again.
    for (const missing of ['nguoi', 'luu-phai']) {
      const interaction = {
        ...INTERACTION,
        data: {
          ...INTERACTION.data,
          options: INTERACTION.data.options.filter(
            (option) => option.name !== missing,
          ),
        },
      };

      await expect(
        chaoMungCommand.execute(interaction, makeDeps(actor(GuildRole.ADMIN))),
      ).rejects.toThrow(missing);
    }
  });

  it('khai báo hai option bắt buộc rồi option bang tuỳ chọn, đúng kiểu Discord', () => {
    const options = chaoMungCommand.definition.options ?? [];

    expect(
      options.map(({ name, type, required }) => ({ name, type, required })),
    ).toEqual([
      {
        name: 'nguoi',
        type: COMMAND_OPTION_TYPE.user,
        required: true,
      },
      {
        name: 'luu-phai',
        type: COMMAND_OPTION_TYPE.channel,
        required: true,
      },
      {
        name: 'bang',
        type: COMMAND_OPTION_TYPE.string,
        required: false,
      },
    ]);

    for (const option of options) {
      expect(option.description.length).toBeGreaterThan(0);
    }
  });
});
