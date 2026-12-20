import { COMMAND_OPTION_TYPE } from './discord.constants';
import {
  type ApplicationCommandInteraction,
  commandOptionValue,
  invokedSubcommand,
} from './interaction.schema';
import type {
  SlashCommandOption,
  SlashCommandOptionChoice,
} from './commands/command.types';

/** Name of the option, used both when registering and when reading the invocation. */
export const GUILD_OPTION = 'bang';

/**
 * The Guilds an Admin can pick: the ids of the `Guild` rows, each under its display name. Static
 * because `register-discord-commands.ts` builds the definitions without booting Nest or reading
 * the database; a Guild added later needs a line here and a `discord:register`. The isolation suite
 * checks this list against the real rows.
 */
export const GUILD_CHOICES: readonly SlashCommandOptionChoice[] = [
  { name: 'Mèo Mập Giang Hồ', value: 'giang-ho' },
  { name: 'Mèo Mập Lon Ton', value: 'lon-ton' },
];

/**
 * The `bang` option every command that acts on a Guild declares. Optional, and read for an Admin
 * only: anyone else always acts in their own Guild whatever they pick.
 */
export const guildOptionDefinition: SlashCommandOption = {
  name: GUILD_OPTION,
  description: 'Chỉ Admin: bang cần thao tác (mặc định là bang của bạn)',
  type: COMMAND_OPTION_TYPE.string,
  required: false,
  choices: [...GUILD_CHOICES],
};

/**
 * The Guild the caller asked for, wherever the command declares the option: at the top level, or
 * inside the subcommand that was invoked.
 * @param interaction - The command invocation
 * @returns The raw option value, or null when it was left empty
 */
export function requestedGuild(
  interaction: ApplicationCommandInteraction,
): string | null {
  return (
    commandOptionValue(interaction, GUILD_OPTION) ??
    invokedSubcommand(interaction)?.option(GUILD_OPTION) ??
    null
  );
}
