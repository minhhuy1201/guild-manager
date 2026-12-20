import { AuditResult, type GrantableCommand } from '@guild/shared/enums';
import { canRunCommand } from '@guild/shared/lib';

import { NOT_LINKED } from './attendance-board';
import { botEntry } from './bot-audit';
import type { CommandDeps, CommandReply } from './commands/command.types';
import { requestedGuild } from './guild-option';
import { callerDiscordId } from './interaction.schema';
import type { ApplicationCommandInteraction } from './interaction.schema';
import { ephemeralText } from './reply';
import type { ResolvedActor } from './actor-resolver';

/**
 * Lives here rather than in `commands/` for the same reason `reply.ts` does: the router imports the
 * command registry, so a helper the commands need must sit outside the router's own file.
 */

/** Shown to a linked caller who may not run the command: a Member, or a Manager not granted it. */
export const NOT_GRANTED = 'Bạn chưa được cấp quyền dùng lệnh này.';

/** Outcome of the command check: either the resolved caller, or the reply to answer them with. */
export type AdminCheck =
  { ok: true; caller: ResolvedActor } | { ok: false; reply: CommandReply };

/**
 * Resolve the caller of an admin-only slash command and refuse anyone who may not run it: an Admin,
 * or a Manager granted this very command.
 *
 * Both refusals are ephemeral and both are the command's own business, so the caller gets the reply
 * back rather than an exception: by the time a service could refuse, a public command like
 * `/thong-bao` would already have posted its message.
 *
 * The two guards keep their order — "you are not linked to a character" comes before "you may not
 * run this", because an unlinked caller has no role to judge in the first place.
 *
 * @param interaction - The validated command invocation
 * @param deps - The services the command may use
 * @param command - The `GrantableCommand` value of the command being run
 * @returns The resolved caller when they may proceed, otherwise the refusal to reply with
 */
export async function requireCommand(
  interaction: ApplicationCommandInteraction,
  deps: CommandDeps,
  command: GrantableCommand,
): Promise<AdminCheck> {
  const discordId = callerDiscordId(interaction);
  const resolved = await deps.actors.resolve(
    discordId,
    requestedGuild(interaction),
  );

  if (!resolved) return { ok: false, reply: ephemeralText(NOT_LINKED) };

  // One place for every admin command, so a new one is logged without anyone remembering to. The
  // entry says the caller was allowed to run it: what the command then does is its own business.
  const isAllowed = canRunCommand(resolved.actor, command);
  await deps.audit.record(
    botEntry(
      resolved,
      discordId,
      `/${interaction.data.name}`,
      isAllowed ? AuditResult.SUCCESS : AuditResult.DENIED,
      interaction.data.options,
    ),
  );

  if (!isAllowed) return { ok: false, reply: ephemeralText(NOT_GRANTED) };

  return { ok: true, caller: resolved };
}
