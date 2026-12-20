import { GuildClass, GuildRole } from '@guild/shared/enums';

import { TACTIC_SCHEMA_VERSION, type TacticScene } from '@guild/shared/schemas';

import { TacticsModule } from '../modules/tactics/tactics.module';
import {
  GUILD_A,
  GUILD_B,
  startIsolationApp,
  type IsolationApp,
} from './isolation-app';

const ADMIN_A = 'tc-discord-admin-a';
const ADMIN_B = 'tc-discord-admin-b';
const MEMBER_A = 'tc-discord-member-a';

const TACTIC_A = 'tc-tactic-a';
const TACTIC_B = 'tc-tactic-b';
const PRESET_B = 'tc-preset-b';

const TAKEN_MESSAGE = 'Đã có quân cờ trùng tên.';

/** A one-stage scene with nothing drawn, valid for both the column and the stages route. */
function emptyScene(): TacticScene {
  return {
    schemaVersion: TACTIC_SCHEMA_VERSION,
    stages: [{ id: 'stage-1', name: 'Giai đoạn 1', elements: [] }],
  };
}

/**
 * Tactics routes against a real PostgreSQL with two Guilds: a Guild sees and writes only its own
 * tactics, token presets and Insignia names, an id of the other Guild answers 404, and a name is
 * taken only inside the Guild that holds it.
 */
describe('tactics across Guilds (real Postgres)', () => {
  let harness: IsolationApp;
  let prisma: IsolationApp['prisma'];

  beforeAll(async () => {
    harness = await startIsolationApp([TacticsModule]);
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
          id: 'tc-admin-a',
          name: 'Admin A',
          guildId: GUILD_A,
          discordId: ADMIN_A,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: 'tc-admin-b',
          name: 'Admin B',
          guildId: GUILD_B,
          discordId: ADMIN_B,
          role: GuildRole.ADMIN,
        },
        {
          ...base,
          id: 'tc-member-a',
          name: 'Mèo Guild A',
          guildId: GUILD_A,
          discordId: MEMBER_A,
        },
      ],
    });
    await prisma.tactic.createMany({
      data: [
        {
          id: TACTIC_A,
          guildId: GUILD_A,
          name: 'Thủ cổng A',
          stages: emptyScene(),
        },
        {
          id: TACTIC_B,
          guildId: GUILD_B,
          name: 'Thủ cổng B',
          stages: emptyScene(),
        },
      ],
    });
    await prisma.tacticTokenPreset.create({
      data: {
        id: PRESET_B,
        guildId: GUILD_B,
        label: 'Đội cảm tử',
        icon: 'skull',
        sortOrder: 1,
      },
    });
  });

  afterEach(cleanUp);

  /** Remove every row this suite writes. */
  async function cleanUp(): Promise<void> {
    await prisma.tactic.deleteMany({});
    await prisma.tacticTokenPreset.deleteMany({});
    await prisma.tacticInsigniaName.deleteMany({});
    await prisma.character.deleteMany({
      where: { id: { startsWith: 'tc-' } },
    });
  }

  describe('tactics', () => {
    it('lists only the active Guild’s tactics', async () => {
      const { status, json } = await harness.send(MEMBER_A, 'GET', '/tactics');

      expect(status).toBe(200);
      expect((json as { id: string }[]).map((tactic) => tactic.id)).toEqual([
        TACTIC_A,
      ]);
    });

    it('creates a tactic in the active Guild', async () => {
      const { status, json } = await harness.send(ADMIN_B, 'POST', '/tactics', {
        name: 'Mở màn B',
      });

      expect(status).toBe(201);
      const created = await prisma.tactic.findUniqueOrThrow({
        where: { id: (json as { id: string }).id },
      });
      expect(created.guildId).toBe(GUILD_B);
    });

    it.each([
      ['reading', 'GET', `/tactics/${TACTIC_B}`, undefined],
      ['renaming', 'PATCH', `/tactics/${TACTIC_B}`, { name: 'Chiếm' }],
      [
        'saving the stages of',
        'PUT',
        `/tactics/${TACTIC_B}/stages`,
        { scene: emptyScene() },
      ],
      ['deleting', 'DELETE', `/tactics/${TACTIC_B}`, undefined],
    ])(
      'answers 404 to %s a Guild B tactic and leaves it untouched',
      async (_case, method, path, body) => {
        const before = await prisma.tactic.findUniqueOrThrow({
          where: { id: TACTIC_B },
        });

        const { status } = await harness.send(ADMIN_A, method, path, body);

        expect(status).toBe(404);
        await expect(
          prisma.tactic.findUniqueOrThrow({ where: { id: TACTIC_B } }),
        ).resolves.toEqual(before);
      },
    );
  });

  describe('token presets', () => {
    it('lists only the active Guild’s presets', async () => {
      const a = await harness.send(MEMBER_A, 'GET', '/tactics/token-presets');
      const b = await harness.send(ADMIN_B, 'GET', '/tactics/token-presets');

      expect(a.json).toEqual([]);
      expect((b.json as { id: string }[]).map((preset) => preset.id)).toEqual([
        PRESET_B,
      ]);
    });

    it('accepts a label the other Guild already uses', async () => {
      const { status, json } = await harness.send(
        ADMIN_A,
        'POST',
        '/tactics/token-presets',
        { label: 'Đội cảm tử', icon: 'skull' },
      );

      expect(status).toBe(201);
      const created = await prisma.tacticTokenPreset.findUniqueOrThrow({
        where: { id: (json as { id: string }).id },
      });
      expect(created).toMatchObject({ guildId: GUILD_A, sortOrder: 1 });
    });

    it('still refuses a label taken inside the same Guild', async () => {
      const { status, json } = await harness.send(
        ADMIN_B,
        'POST',
        '/tactics/token-presets',
        { label: ' đội CẢM TỬ ', icon: 'skull' },
      );

      expect(status).toBe(409);
      expect(json).toMatchObject({ message: TAKEN_MESSAGE });
    });

    it('answers 404 to deleting a Guild B preset and keeps it', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'DELETE',
        `/tactics/token-presets/${PRESET_B}`,
      );

      expect(status).toBe(404);
      await expect(
        prisma.tacticTokenPreset.count({ where: { id: PRESET_B } }),
      ).resolves.toBe(1);
    });
  });

  describe('Insignia names', () => {
    /**
     * The current name of one Insignia as a Guild's actor sees it.
     * @param discordId - Discord ID of the actor
     * @param key - Which Insignia
     * @returns Its label
     */
    async function insigniaLabel(
      discordId: string,
      key: string,
    ): Promise<string | undefined> {
      const { json } = await harness.send(
        discordId,
        'GET',
        '/tactics/insignia',
      );

      return (json as { key: string; label: string }[]).find(
        (entry) => entry.key === key,
      )?.label;
    }

    it('renaming in one Guild leaves the other on its default name', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'PUT',
        '/tactics/insignia/scout',
        { label: 'Do thám' },
      );

      expect(status).toBe(200);
      expect(await insigniaLabel(MEMBER_A, 'scout')).toBe('Do thám');
      expect(await insigniaLabel(ADMIN_B, 'scout')).toBe('Trinh sát');
    });

    it('accepts a name the other Guild gave a preset', async () => {
      const { status } = await harness.send(
        ADMIN_A,
        'PUT',
        '/tactics/insignia/scout',
        { label: 'Đội cảm tử' },
      );

      expect(status).toBe(200);
    });

    it('restoring in one Guild keeps the other Guild’s name', async () => {
      await harness.send(ADMIN_A, 'PUT', '/tactics/insignia/scout', {
        label: 'Do thám A',
      });
      await harness.send(ADMIN_B, 'PUT', '/tactics/insignia/scout', {
        label: 'Do thám B',
      });

      const { status } = await harness.send(
        ADMIN_A,
        'DELETE',
        '/tactics/insignia/scout',
      );

      expect(status).toBe(204);
      expect(await insigniaLabel(MEMBER_A, 'scout')).toBe('Trinh sát');
      expect(await insigniaLabel(ADMIN_B, 'scout')).toBe('Do thám B');
    });
  });
});
