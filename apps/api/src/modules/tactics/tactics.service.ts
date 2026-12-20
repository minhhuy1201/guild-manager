import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { TacticInsigniaKey } from '@guild/shared/enums';
import {
  NUMBERED_TEAM_COUNT,
  TACTIC_INSIGNIA,
  tacticInsigniaOf,
  numberedTeamLabel,
} from '@guild/shared/lib';
import type {
  CreateTacticInput,
  CreateTokenPresetInput,
  GuildId,
  TacticDetail,
  TacticInsigniaEntry,
  TacticScene,
  TacticSummary,
  TacticTokenPreset,
  UpdateTacticInput,
} from '@guild/shared/schemas';

import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  emptyScene,
  toDetail,
  toInsignia,
  toPreset,
  toSummary,
  type TacticRow,
} from './tactics.codec';

/** Prisma error code for a unique constraint violation (here, two presets sharing a label). */
const UNIQUE_VIOLATION = 'P2002';

/** Prisma error code for "record to update or delete does not exist". */
const RECORD_NOT_FOUND = 'P2025';

/**
 * What every path answers when the tactic is gone.
 * One constant because a write races a delete: the pre-read and the write itself must blame the
 * same thing in the same words.
 */
const TACTIC_NOT_FOUND = 'Không tìm thấy chiến thuật.';
const TOKEN_NAME_TAKEN = 'Đã có quân cờ trùng tên.';

@Injectable()
export class TacticsService {
  private readonly logger = new Logger(TacticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every tactic of a Guild, newest edit first. The scene is read only to count stages, never
   * returned.
   * @param guildId - The active Guild
   * @returns Tactic summaries
   */
  async list(guildId: GuildId): Promise<TacticSummary[]> {
    const rows = await this.prisma.tactic.findMany({
      where: { guildId },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.map((row) => toSummary(row));
  }

  /**
   * One tactic with its whole scene.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @returns The tactic
   * @throws NotFoundException when no tactic of that Guild carries that id
   */
  async get(guildId: GuildId, id: string): Promise<TacticDetail> {
    return toDetail(await this.requireTactic(guildId, id));
  }

  /**
   * Create a tactic holding a single empty stage.
   * @param guildId - The Guild the tactic belongs to
   * @param input - name, and an optional description
   * @returns The tactic just created
   */
  async create(
    guildId: GuildId,
    input: CreateTacticInput,
  ): Promise<TacticDetail> {
    const row = await this.prisma.tactic.create({
      data: {
        guildId,
        name: input.name,
        description: input.description,
        stages: emptyScene(),
      },
    });

    return toDetail(row);
  }

  /**
   * Rename a tactic, or rewrite its description or its notes. The scene has its own endpoint.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @param input - The fields to change; an absent field is left alone
   * @returns The updated summary
   * @throws NotFoundException when no tactic of that Guild carries that id
   */
  async update(
    guildId: GuildId,
    id: string,
    input: UpdateTacticInput,
  ): Promise<TacticSummary> {
    try {
      return toSummary(
        await this.prisma.tactic.update({
          where: { id, guildId },
          data: {
            name: input.name,
            description: input.description,
            notes: input.notes,
          },
        }),
      );
    } catch (error) {
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException(TACTIC_NOT_FOUND);
      }
      throw error;
    }
  }

  /**
   * Overwrite the whole scene. No optimistic locking: last writer wins, exactly like
   * `PUT /team-builder/formations/:sessionId` (architecture.md section 8).
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @param scene - The whole scene document, already validated by the DTO
   * @returns The tactic with the scene just written
   * @throws NotFoundException when no tactic of that Guild carries that id
   */
  async saveStages(
    guildId: GuildId,
    id: string,
    scene: TacticScene,
  ): Promise<TacticDetail> {
    try {
      return toDetail(
        await this.prisma.tactic.update({
          where: { id, guildId },
          data: { stages: scene },
        }),
      );
    } catch (error) {
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException(TACTIC_NOT_FOUND);
      }
      throw error;
    }
  }

  /**
   * Delete a tactic.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @throws NotFoundException when no tactic of that Guild carries that id
   */
  async remove(guildId: GuildId, id: string): Promise<void> {
    try {
      await this.prisma.tactic.delete({ where: { id, guildId } });
    } catch (error) {
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException(TACTIC_NOT_FOUND);
      }
      throw error;
    }
  }

  /**
   * The seven Insignia in display order, each under its current name: the Guild's own when it set
   * one, else the default. A stored name whose key is no longer in the shared list is skipped and
   * logged, never returned.
   * @param guildId - The active Guild
   * @returns Every Insignia, always all of them
   */
  async listInsignia(guildId: GuildId): Promise<TacticInsigniaEntry[]> {
    const rows = await this.prisma.tacticInsigniaName.findMany({
      where: { guildId },
    });
    const known = new Set<string>(TACTIC_INSIGNIA.map(({ key }) => key));
    const labelByKey = new Map<string, string>();

    for (const row of rows) {
      if (!known.has(row.key)) {
        this.logger.warn(
          `Ignoring a stored Insignia name for unknown key "${row.key}".`,
        );
        continue;
      }
      labelByKey.set(row.key, row.label);
    }

    return TACTIC_INSIGNIA.map((insignia) =>
      toInsignia(insignia, labelByKey.get(insignia.key)),
    );
  }

  /**
   * Give an Insignia the Guild's own name. A name equal to the default restores it instead, so no
   * stored row ever repeats a default. Only names inside the same Guild count as taken.
   * @param guildId - The active Guild
   * @param key - Which Insignia
   * @param label - The new name, already trimmed
   * @returns The Insignia as it now stands
   * @throws ConflictException when another Insignia (current or default name), a numbered team or a preset already has that name
   */
  async renameInsignia(
    guildId: GuildId,
    key: TacticInsigniaKey,
    label: string,
  ): Promise<TacticInsigniaEntry> {
    const insignia = tacticInsigniaOf(key);

    if (comparableLabel(label) === comparableLabel(insignia.defaultLabel)) {
      await this.resetInsignia(guildId, key);

      return toInsignia(insignia, undefined);
    }

    const current = await this.listInsignia(guildId);
    const takenByInsignia = current
      .filter((entry) => entry.key !== key)
      .flatMap((entry) => insigniaLabels(entry));
    const presets = await this.prisma.tacticTokenPreset.findMany({
      where: { guildId },
    });
    const taken = [
      ...takenByInsignia,
      ...numberedTeamLabels(),
      ...presets.map((preset) => preset.label),
    ];

    if (isLabelTaken(label, taken)) {
      throw new ConflictException(TOKEN_NAME_TAKEN);
    }

    const stored = await this.prisma.tacticInsigniaName.upsert({
      where: { guildId_key: { guildId, key } },
      create: { guildId, key, label },
      update: { label },
    });

    return toInsignia(insignia, stored.label);
  }

  /**
   * Restore an Insignia's default name. Calling it on one already wearing the default succeeds.
   * @param guildId - The active Guild
   * @param key - Which Insignia
   */
  async resetInsignia(guildId: GuildId, key: TacticInsigniaKey): Promise<void> {
    await this.prisma.tacticInsigniaName.deleteMany({
      where: { guildId, key },
    });
  }

  /**
   * A Guild's saved token palette presets, in display order.
   * @param guildId - The active Guild
   * @returns Presets ordered by sortOrder
   */
  async listPresets(guildId: GuildId): Promise<TacticTokenPreset[]> {
    const rows = await this.prisma.tacticTokenPreset.findMany({
      where: { guildId },
      orderBy: { sortOrder: 'asc' },
    });

    return rows.map((row) => toPreset(row));
  }

  /**
   * Add a preset at the end of the Guild's palette.
   * @param guildId - The Guild the preset belongs to
   * @param input - label and icon key
   * @returns The preset just created
   * @throws ConflictException when another preset of the Guild (after trim, NFC and lowercase), an Insignia (current or default name) or a numbered team already has that name
   */
  async createPreset(
    guildId: GuildId,
    input: CreateTokenPresetInput,
  ): Promise<TacticTokenPreset> {
    const insignia = await this.listInsignia(guildId);
    const existing = await this.prisma.tacticTokenPreset.findMany({
      where: { guildId },
      orderBy: { sortOrder: 'asc' },
    });

    if (
      isLabelTaken(input.label, [
        ...insignia.flatMap((entry) => insigniaLabels(entry)),
        ...numberedTeamLabels(),
        ...existing.map((preset) => preset.label),
      ])
    ) {
      throw new ConflictException(TOKEN_NAME_TAKEN);
    }

    const sortOrder = (existing.at(-1)?.sortOrder ?? 0) + 1;

    try {
      return toPreset(
        await this.prisma.tacticTokenPreset.create({
          data: { guildId, label: input.label, icon: input.icon, sortOrder },
        }),
      );
    } catch (error) {
      if (isPrismaError(error, UNIQUE_VIOLATION)) {
        throw new ConflictException(TOKEN_NAME_TAKEN);
      }
      throw error;
    }
  }

  /**
   * Delete a preset. Tactics already drawn keep the tokens they captured.
   * @param guildId - The active Guild
   * @param id - Preset id
   * @throws NotFoundException when no preset of that Guild carries that id
   */
  async removePreset(guildId: GuildId, id: string): Promise<void> {
    try {
      await this.prisma.tacticTokenPreset.delete({ where: { id, guildId } });
    } catch (error) {
      if (isPrismaError(error, RECORD_NOT_FOUND)) {
        throw new NotFoundException('Không tìm thấy quân cờ.');
      }
      throw error;
    }
  }

  /**
   * Read a tactic row of a Guild or fail with the Vietnamese not-found message. Another Guild's
   * tactic answers the same as a missing one, so its existence does not leak.
   * @param guildId - The active Guild
   * @param id - Tactic id
   * @returns The row
   * @throws NotFoundException when no tactic of that Guild carries that id
   */
  private async requireTactic(
    guildId: GuildId,
    id: string,
  ): Promise<TacticRow> {
    const row = await this.prisma.tactic.findFirst({ where: { id, guildId } });

    if (!row) {
      throw new NotFoundException(TACTIC_NOT_FOUND);
    }

    return row;
  }
}

/**
 * Whether an unknown error is a Prisma error carrying a given code.
 * @param error - The caught value
 * @param code - The Prisma error code to match
 * @returns True when it is that Prisma error
 */
function isPrismaError(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}

/**
 * The names an Insignia holds: its current one and its default. The default stays reserved while
 * the Insignia is renamed, so restoring it can never collide with another token.
 * @param entry - An Insignia as listed
 * @returns Both names
 */
function insigniaLabels(entry: TacticInsigniaEntry): string[] {
  return [entry.label, entry.defaultLabel];
}

/**
 * A name as it is compared for duplicates: trimmed, NFC and lowercase.
 * @param label - Any token name
 * @returns The comparable form
 */
function comparableLabel(label: string): string {
  return label.trim().normalize('NFC').toLowerCase();
}

/**
 * Whether a name equals any of the taken ones once both sides are normalised.
 * @param label - The name about to be saved
 * @param taken - Names already in use
 * @returns True when it would duplicate one
 */
function isLabelTaken(label: string, taken: readonly string[]): boolean {
  const wanted = comparableLabel(label);

  return taken.some((name) => comparableLabel(name) === wanted);
}

/**
 * The labels of the numbered team tokens, "Đội 1" to "Đội 10".
 * @returns One label per team
 */
function numberedTeamLabels(): string[] {
  return Array.from({ length: NUMBERED_TEAM_COUNT }, (_, index) =>
    numberedTeamLabel(index + 1),
  );
}
