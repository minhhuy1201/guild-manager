import { GuildClass, GuildRole } from '@guild/shared/enums';

import { vn } from '../__tests__/vn-date';
import { AttendanceModule } from '../modules/attendance/attendance.module';
import { BattleSessionsModule } from '../modules/battle-sessions/battle-sessions.module';
import {
  ActorResolver,
  AdminAlertService,
  DmSenderService,
  GUILD_CHOICES,
  ReminderService,
} from '../modules/discord-bot/discord-bot.public';
import { DiscordBotModule } from '../modules/discord-bot/discord-bot.module';
import { GuildsService } from '../modules/guilds/guilds.public';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** A Wednesday: a deadline before noon on Thursday is reminded today. */
const NOW = vn('2026-07-22T10:00');
const WEEK_START = vn('2026-07-20T00:00');

const ADMIN_A = 'bot-discord-admin-a';
const MEMBER_A = 'bot-discord-member-a';
const MEMBER_B = 'bot-discord-member-b';

const SCRIM_A = 'bot-scrim-a';
const SCRIM_B = 'bot-scrim-b';

/** A Thursday scrim of the open week whose deadline falls due for today's reminder. */
const SCRIM = {
  dateTime: vn('2026-07-23T20:00'),
  deadline: vn('2026-07-23T11:00'),
  weekStart: WEEK_START,
  isGuildWar: false,
};

/**
 * The Discord bot's per-Guild behaviour against a real PostgreSQL with two Guilds: the cron reminds
 * each Guild's own members about its own battle days and alerts its own channel, an Admin picks the
 * Guild they act in, and the `bang` choices are the Guild rows.
 */
describe('Discord bot across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp(
      [BattleSessionsModule, AttendanceModule, DiscordBotModule],
      NOW,
    );
    prisma = harness.prisma;
  });

  afterAll(async () => {
    await harness.close();
  });

  beforeEach(async () => {
    await cleanUp();

    const base = { guildClass: GuildClass.CUU_LINH };
    await prisma.character.createMany({
      data: [
        {
          ...base,
          id: 'bot-admin-a',
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: 'bot-member-a',
          name: 'Mèo Guild A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
        {
          ...base,
          id: 'bot-member-b',
          name: 'Mèo Guild B',
          guildId: GUILD_B,
          discordId: MEMBER_B,
        },
      ],
    });
    await prisma.battleSession.createMany({
      data: [
        { ...SCRIM, id: SCRIM_A, guildId: GUILD_A },
        { ...SCRIM, id: SCRIM_B, guildId: GUILD_B },
      ],
    });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await cleanUp();
  });

  /** Remove every row this suite writes; Guild Wars are generated at read time, so all of them go. */
  async function cleanUp(): Promise<void> {
    await prisma.battleSession.deleteMany({});
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'bot-' } },
    });
  }

  describe('the reminder cron', () => {
    it('reminds each Guild’s members about that Guild’s days and alerts that Guild’s channel', async () => {
      const sendAll = jest
        .spyOn(harness.get(DmSenderService), 'sendAll')
        .mockImplementation((recipients) =>
          Promise.resolve(
            recipients.map((recipient) =>
              recipient.discordId === MEMBER_A ? 'blocked' : 'sent',
            ),
          ),
        );
      const post = jest
        .spyOn(harness.get(AdminAlertService), 'post')
        .mockResolvedValue(undefined);

      const outcomes = await harness.get(ReminderService).runScheduled();

      expect(Object.keys(outcomes).sort((a, b) => a.localeCompare(b))).toEqual([
        GUILD_A,
        GUILD_B,
      ]);
      const recipients = sendAll.mock.calls.map(([batch]) =>
        batch.map((recipient) => recipient.discordId),
      );
      // One batch per Guild: nobody is reminded about the other Guild's day.
      expect(recipients).toHaveLength(2);
      expect(recipients).toContainEqual([ADMIN_A, MEMBER_A]);
      expect(recipients).toContainEqual([MEMBER_B]);
      // Only Guild A had someone unreachable, so only its alert fired.
      expect(post.mock.calls.map(([guildId]) => guildId)).toEqual([GUILD_A]);
    });
  });

  describe('the acting Guild', () => {
    it('lets an Admin act in the Guild they pick, and nobody else', async () => {
      const resolver = harness.get(ActorResolver);

      await expect(resolver.resolve(ADMIN_A)).resolves.toMatchObject({
        guildId: GUILD_A,
      });
      await expect(resolver.resolve(ADMIN_A, GUILD_B)).resolves.toMatchObject({
        guildId: GUILD_B,
      });
      await expect(resolver.resolve(MEMBER_A, GUILD_B)).resolves.toMatchObject({
        guildId: GUILD_A,
      });
      await expect(resolver.resolve(ADMIN_A, 'khong-co')).rejects.toThrow(
        'Bang được chọn không tồn tại.',
      );
    });
  });

  it('offers the `bang` choices of exactly the Guild rows', async () => {
    const ids = await harness.get(GuildsService).ids();

    expect(
      GUILD_CHOICES.map((choice) => choice.value).sort((a, b) =>
        a.localeCompare(b),
      ),
    ).toEqual([...ids].sort((a, b) => a.localeCompare(b)));
  });
});
