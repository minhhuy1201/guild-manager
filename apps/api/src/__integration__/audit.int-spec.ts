import {
  AuditResult,
  AuditSource,
  Capability,
  GuildClass,
  GuildRole,
} from '@guild/shared/enums';
import { vnDateKey } from '@guild/shared/lib';
import { AUDIT_RETENTION_DAYS, type AuditPage } from '@guild/shared/schemas';

import { AuditModule } from '../modules/audit/audit.module';
import { AuditService } from '../modules/audit/audit.public';
import { CharactersModule } from '../modules/characters/characters.module';
import { CharactersService } from '../modules/characters/characters.public';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

/** Discord IDs of the actors. Every one starts with `au-`, which the filters and the clean-up use. */
const ADMIN = 'au-discord-admin';
const LEADER_A = 'au-discord-leader-a';
const LEADER_B = 'au-discord-leader-b';
const MANAGER_A = 'au-discord-manager-a';
const MEMBER_A = 'au-discord-member-a';

/** Row ids; clean-up removes every `au-` row. */
const MEMBER_A_ID = 'au-member-a';
const LEADER_A_ID = 'au-leader-a';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * The "Nhật ký" against a real PostgreSQL: the interceptor and the filter writing through the real
 * guards, what each role sees, and the retention sweep.
 */
describe('Audit log (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];
  let audit: AuditService;
  let characters: CharactersService;

  beforeAll(async () => {
    harness = await startIsolationApp([CharactersModule, AuditModule]);
    prisma = harness.prisma;
    audit = harness.get(AuditService);
    characters = harness.get(CharactersService);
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
          id: 'au-admin',
          name: 'Admin AU',
          guildId: GUILD_A,
          discordId: ADMIN,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: LEADER_A_ID,
          name: 'Đương Gia AU A',
          guildId: GUILD_A,
          discordId: LEADER_A,
          role: GuildRole.GUILD_LEADER,
        },
        {
          ...base,
          id: 'au-leader-b',
          name: 'Đương Gia AU B',
          guildId: GUILD_B,
          discordId: LEADER_B,
          role: GuildRole.GUILD_LEADER,
        },
        {
          ...base,
          id: 'au-manager-a',
          name: 'Quản lý AU A',
          guildId: GUILD_A,
          discordId: MANAGER_A,
          role: GuildRole.MANAGER,
          capabilities: [Capability.MEMBERS],
        },
        {
          ...base,
          id: MEMBER_A_ID,
          name: 'Mèo AU A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
      ],
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes, entries included. */
  async function cleanUp(): Promise<void> {
    await prisma.auditEntry.deleteMany({
      where: { actorDiscordId: { startsWith: 'au-' } },
    });
    await prisma.character.deleteMany({ where: { id: { startsWith: 'au-' } } });
  }

  /**
   * Read the log as someone, narrowed to this suite's actors so other suites' rows never count.
   * @param discordId - Who reads
   * @param query - Extra query string, without a leading `?`
   * @returns The status and the page
   */
  async function readLog(
    discordId: string,
    query = '',
  ): Promise<{ status: number; page: AuditPage }> {
    const { status, json } = await harness.send(
      discordId,
      'GET',
      `/audit?pageSize=50${query.includes('actor=') ? '' : '&actor=au-'}${query ? `&${query}` : ''}`,
    );

    return { status, page: status === 200 ? (json as AuditPage) : emptyPage() };
  }

  /**
   * Write an entry of this suite's, through the one writer.
   * @param guildId - Its Guild, null for the whole Federation
   * @param action - Its action
   * @param discordId - Its doer
   * @returns A promise resolving once written
   */
  function record(
    guildId: string | null,
    action: string,
    discordId = 'au-discord-x',
  ): Promise<void> {
    return audit.record({
      actor: {
        discordId,
        role: GuildRole.MANAGER,
        memberId: null,
        name: 'Người AU',
      },
      guildId,
      source: AuditSource.WEB,
      action,
      result: AuditResult.SUCCESS,
    });
  }

  describe('writing', () => {
    it('records a Guild Leader editing a member with the before and after of the change', async () => {
      const { status } = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { role: GuildRole.MANAGER, capabilities: [Capability.TACTICS] },
      );
      expect(status).toBe(200);

      const entries = await prisma.auditEntry.findMany({
        where: { actorDiscordId: LEADER_A },
      });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        source: AuditSource.WEB,
        result: AuditResult.SUCCESS,
        guildId: GUILD_A,
        actorName: 'Đương Gia AU A',
        actorRole: GuildRole.GUILD_LEADER,
        actorMemberId: LEADER_A_ID,
        action: 'PATCH /characters/:id',
        targetId: MEMBER_A_ID,
        payload: {
          role: GuildRole.MANAGER,
          capabilities: [Capability.TACTICS],
        },
        before: { role: GuildRole.MEMBER, capabilities: [], name: 'Mèo AU A' },
        after: {
          role: GuildRole.MANAGER,
          capabilities: [Capability.TACTICS],
          name: 'Mèo AU A',
        },
      });
    });

    it('records a refusal as DENIED for any role, and nothing for a validation error', async () => {
      const refused = await harness.send(
        MEMBER_A,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { name: 'X' },
      );
      const invalid = await harness.send(
        LEADER_A,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { name: '' },
      );
      expect(refused.status).toBe(403);
      expect(invalid.status).toBe(400);

      const entries = await prisma.auditEntry.findMany({
        where: { actorDiscordId: { startsWith: 'au-' } },
      });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        actorDiscordId: MEMBER_A,
        actorRole: GuildRole.MEMBER,
        result: AuditResult.DENIED,
        action: 'PATCH /characters/:id',
      });
    });

    it('records nothing for a read', async () => {
      await harness.send(LEADER_A, 'GET', '/characters');

      await expect(
        prisma.auditEntry.count({ where: { actorDiscordId: LEADER_A } }),
      ).resolves.toBe(0);
    });
  });

  describe('who sees what', () => {
    beforeEach(async () => {
      await record(GUILD_A, 'action-a');
      await record(GUILD_B, 'action-b');
      await record(null, 'action-federation');
    });

    it('shows a Guild Leader their own Guild only, whatever Guild they ask for', async () => {
      const own = await readLog(LEADER_A);
      const asked = await readLog(LEADER_A, `guildId=${GUILD_B}`);

      expect(own.page.items.map((entry) => entry.action)).toEqual(['action-a']);
      expect(asked.page.items.map((entry) => entry.action)).toEqual([
        'action-a',
      ]);
    });

    it('shows each Guild Leader their Guild: B never sees A', async () => {
      const { page } = await readLog(LEADER_B);

      expect(page.items.map((entry) => entry.action)).toEqual(['action-b']);
    });

    it('shows an Admin every Guild and the Federation-level entries, newest first', async () => {
      const { page } = await readLog(ADMIN);

      expect(page.items.map((entry) => entry.action)).toEqual([
        'action-federation',
        'action-b',
        'action-a',
      ]);
      expect(
        page.items.find((e) => e.action === 'action-a')?.guildName,
      ).toEqual(expect.any(String));
    });

    it('lets only an Admin narrow by Guild', async () => {
      const { page } = await readLog(ADMIN, `guildId=${GUILD_B}`);

      expect(page.items.map((entry) => entry.action)).toEqual(['action-b']);
    });

    it.each([
      ['Manager', MANAGER_A],
      ['Member', MEMBER_A],
    ])('refuses a %s', async (_role, discordId) => {
      const { status } = await readLog(discordId);

      expect(status).toBe(403);
    });
  });

  describe('Guild move', () => {
    /**
     * Both Guild Leaders read the log and each must find the move from A to B.
     * @param action - The action of the line to look for
     * @returns Each leader's lines of that move
     */
    async function linesOfMove(
      action: string,
    ): Promise<{ a: AuditPage['items']; b: AuditPage['items'] }> {
      const [a, b] = await Promise.all(
        [LEADER_A, LEADER_B].map((leader) => readLog(leader)),
      );

      return {
        a: a.page.items.filter((entry) => entry.action === action),
        b: b.page.items.filter((entry) => entry.action === action),
      };
    }

    it('shows a sign-in move to the Leaders of both Guilds as one event', async () => {
      await characters.moveToGuild(MEMBER_A_ID, GUILD_B, 'SIGN_IN');

      const { a, b } = await linesOfMove('Chuyển bang lúc đăng nhập');

      expect(a).toHaveLength(1);
      expect(b).toHaveLength(1);
      expect(a[0]).toMatchObject({
        at: b[0].at,
        before: { guildId: GUILD_A },
        after: { guildId: GUILD_B },
        payload: { fromGuildId: GUILD_A, toGuildId: GUILD_B },
      });
      expect(b[0].payload).toEqual(a[0].payload);
      expect(b[0].before).toEqual(a[0].before);
      expect(b[0].after).toEqual(a[0].after);
    });

    it('shows an Admin move on the web to both Leaders, one line per Guild', async () => {
      const { status } = await harness.send(
        ADMIN,
        'PATCH',
        `/characters/${MEMBER_A_ID}`,
        { guildId: GUILD_B },
      );
      expect(status).toBe(200);

      const entries = await prisma.auditEntry.findMany({
        where: { targetId: MEMBER_A_ID },
      });
      const a = await readLog(LEADER_A);
      const b = await readLog(LEADER_B);

      expect(entries.filter((e) => e.guildId === GUILD_A)).toHaveLength(1);
      expect(entries.filter((e) => e.guildId === GUILD_B)).toHaveLength(1);
      expect(a.page.items.map((e) => e.action)).toContain(
        'PATCH /characters/:id',
      );
      expect(b.page.items).toHaveLength(1);
      expect(b.page.items[0]).toMatchObject({
        action: 'Chuyển bang trên tab Thành viên',
        payload: { fromGuildId: GUILD_A, toGuildId: GUILD_B },
        before: { guildId: GUILD_A },
        after: { guildId: GUILD_B },
      });
    });
  });

  describe('filters and paging', () => {
    it('filters by doer, action and date range, and pages', async () => {
      await record(GUILD_A, 'POST /alpha', 'au-discord-one');
      await record(GUILD_A, 'POST /beta', 'au-discord-two');
      await record(GUILD_A, 'PUT /alpha', 'au-discord-two');

      const byActor = await readLog(ADMIN, 'actor=au-discord-two');
      const byAction = await readLog(ADMIN, 'action=alpha');
      const today = vnDateKey(new Date());
      const inRange = await readLog(ADMIN, `from=${today}&to=${today}`);
      const future = await readLog(ADMIN, 'from=2999-01-01');
      const paged = await readLog(ADMIN, 'page=1');

      expect(byActor.page.total).toBe(2);
      expect(byAction.page.total).toBe(2);
      expect(inRange.page.total).toBe(3);
      expect(future.page.total).toBe(0);
      expect(paged.page).toMatchObject({ page: 1, pageSize: 50, total: 3 });
    });
  });

  describe('retention', () => {
    it('deletes entries older than a year and keeps the rest', async () => {
      const now = new Date();
      const entry = {
        actorDiscordId: 'au-discord-old',
        actorName: 'Cũ',
        actorRole: GuildRole.MANAGER,
        source: AuditSource.WEB,
        action: 'old',
        result: AuditResult.SUCCESS,
      };
      await prisma.auditEntry.createMany({
        data: [
          {
            ...entry,
            action: 'too-old',
            at: new Date(
              now.getTime() - (AUDIT_RETENTION_DAYS + 1) * MS_PER_DAY,
            ),
          },
          {
            ...entry,
            action: 'still-kept',
            at: new Date(
              now.getTime() - (AUDIT_RETENTION_DAYS - 1) * MS_PER_DAY,
            ),
          },
        ],
      });

      const deleted = await audit.sweep(now);

      expect(deleted).toBeGreaterThanOrEqual(1);
      const left = await prisma.auditEntry.findMany({
        where: { actorDiscordId: 'au-discord-old' },
      });
      expect(left.map((row) => row.action)).toEqual(['still-kept']);
    });
  });
});

/**
 * An empty page, for a refused read.
 * @returns A page with no rows
 */
function emptyPage(): AuditPage {
  return { items: [], total: 0, page: 1, pageSize: 50 };
}
