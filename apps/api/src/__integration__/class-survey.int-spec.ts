import { GuildClass, GuildRole } from '@guild/shared/enums';

import { TOKEN_TYPE, type RequestActor } from '../common';

import { ClassSurveyModule } from '../modules/class-survey/class-survey.module';
import { ClassSurveyService } from '../modules/class-survey/class-survey.public';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const NOW = new Date('2026-11-01T05:00:00.000Z');
const FUTURE = new Date('2026-11-06T16:59:59.999Z');

const ADMIN_A = 'cs-discord-admin-a';
const MEMBER_A = 'cs-discord-member-a';
const MEMBER_B = 'cs-discord-member-b';

const ADMIN_A_ID = 'cs-admin-a';
const MEMBER_A_ID = 'cs-member-a';
const MEMBER_B_ID = 'cs-member-b';

const SURVEY_A = 'cs-survey-a';
const SURVEY_B = 'cs-survey-b';

/**
 * The opener the Discord command hands to the service; only its Discord ID is stored.
 * @param discordId - Discord ID of the opener
 * @returns A request actor
 */
function actorOf(discordId: string): RequestActor {
  return {
    sub: discordId,
    role: GuildRole.ADMIN,
    type: TOKEN_TYPE.access,
    capabilities: [],
    grantedCommands: [],
  };
}

/**
 * Class survey routes and the Discord-only rules against a real PostgreSQL with two Guilds: each
 * Guild opens, lists and answers only its own survey, and an open survey of one Guild never blocks
 * the other from opening its own.
 */
describe('class surveys across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];
  let surveys: ClassSurveyService;

  beforeAll(async () => {
    harness = await startIsolationApp([ClassSurveyModule], NOW);
    prisma = harness.prisma;
    surveys = harness.get(ClassSurveyService);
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
          id: ADMIN_A_ID,
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: MEMBER_A_ID,
          name: 'Mèo A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
        {
          ...base,
          id: MEMBER_B_ID,
          name: 'Mèo B',
          guildId: GUILD_B,
          discordId: MEMBER_B,
        },
      ],
    });
    // Guild A's only survey is closed and Guild B's is open and newer, so a read that ignored the
    // Guild would return B's.
    await prisma.classSurvey.createMany({
      data: [
        {
          id: SURVEY_A,
          guildId: GUILD_A,
          title: 'Đợt A',
          closesAt: new Date('2026-10-01T16:59:59.999Z'),
          createdAt: new Date('2026-09-25T05:00:00.000Z'),
          createdById: ADMIN_A,
        },
        {
          id: SURVEY_B,
          guildId: GUILD_B,
          title: 'Đợt B',
          closesAt: FUTURE,
          createdAt: new Date('2026-10-30T05:00:00.000Z'),
          createdById: MEMBER_B,
        },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes; answers go with their survey. */
  async function cleanUp(): Promise<void> {
    await prisma.classSurvey.deleteMany({});
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'cs-' } },
    });
  }

  it('shows the active Guild’s survey with only its members', async () => {
    const { status, json } = await harness.send(
      ADMIN_A,
      'GET',
      '/class-surveys/current',
    );

    expect(status).toBe(200);
    const view = json as {
      survey: { id: string };
      members: { id: string }[];
    };
    expect(view.survey.id).toBe(SURVEY_A);
    expect(view.members.map((member) => member.id)).toEqual([
      ADMIN_A_ID,
      MEMBER_A_ID,
    ]);
  });

  it('saves an answer to the caller’s own Guild survey', async () => {
    const { status } = await harness.send(
      MEMBER_B,
      'PUT',
      `/class-surveys/${SURVEY_B}/answers/me`,
      { kind: 'KEEP' },
    );

    expect(status).toBe(200);
    await expect(
      prisma.classSurveyAnswer.count({ where: { surveyId: SURVEY_B } }),
    ).resolves.toBe(1);
  });

  it('answers 404 to an answer on the other Guild’s survey and saves nothing', async () => {
    const { status } = await harness.send(
      MEMBER_A,
      'PUT',
      `/class-surveys/${SURVEY_B}/answers/me`,
      { kind: 'KEEP' },
    );

    expect(status).toBe(404);
    await expect(prisma.classSurveyAnswer.count()).resolves.toBe(0);
  });

  it('opens a survey in one Guild while the other Guild has one open', async () => {
    const opened = await surveys.open(
      GUILD_A,
      'Đợt A2',
      FUTURE,
      actorOf(ADMIN_A),
    );

    const row = await prisma.classSurvey.findUniqueOrThrow({
      where: { id: opened.id },
    });
    expect(row.guildId).toBe(GUILD_A);
  });

  it('still refuses a second open survey in the same Guild', async () => {
    await expect(
      surveys.open(GUILD_B, 'Đợt B2', FUTURE, actorOf(MEMBER_B)),
    ).rejects.toThrow('Đang có một đợt khảo sát chưa hết hạn.');
    await expect(
      prisma.classSurvey.count({ where: { guildId: GUILD_B } }),
    ).resolves.toBe(1);
  });

  it('reminds only the members of the Guild whose survey is open', async () => {
    await expect(surveys.unanswered(GUILD_A)).resolves.toBeNull();

    const targets = await surveys.unanswered(GUILD_B);

    expect(targets?.survey.id).toBe(SURVEY_B);
    expect(targets?.unanswered.map((member) => member.id)).toEqual([
      MEMBER_B_ID,
    ]);
  });

  it('draws no Discord panel for the other Guild’s survey', async () => {
    await expect(
      surveys.panelFor(GUILD_A, SURVEY_B, MEMBER_A_ID),
    ).resolves.toBeNull();
    await expect(
      surveys.panelFor(GUILD_B, SURVEY_B, MEMBER_B_ID),
    ).resolves.not.toBeNull();
  });
});
