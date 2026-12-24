import { chaoMungCommand } from './chao-mung.command';
import type {
  CommandResult,
  SlashCommand,
  SlashCommandDefinition,
} from './command.types';
import { diemDanhHoCommand } from './diem-danh-ho.command';
import { diemDanhCommand } from './diem-danh.command';
// import { khaoSatLuuPhaiCommand } from './khao-sat-luu-phai.command';
import { nhacDiemDanhCommand } from './nhac-diem-danh.command';
import { pingCommand } from './ping.command';
import { povCommand } from './pov.command';
import { thongBaoCommand } from './thong-bao.command';
import { voiceSnapshotCommand } from './voice-snapshot.command';

/**
 * Every command the bot answers.
 *
 * Adding a command is: one new file next to this one, one line here. Nothing else in the module
 * changes.
 */
export const commands: readonly SlashCommand<CommandResult>[] = [
  pingCommand,
  diemDanhCommand,
  diemDanhHoCommand,
  thongBaoCommand,
  nhacDiemDanhCommand,
  chaoMungCommand,
  // Off until the guild runs a class survey again: restore this line and its import, then run
  // `discord:register`.
  // khaoSatLuuPhaiCommand,
  povCommand,
  voiceSnapshotCommand,
];

/** Exactly what `discord:register` sends to Discord. */
export const commandDefinitions: readonly SlashCommandDefinition[] =
  commands.map((command) => command.definition);
