/**
 * Public API of the discord-bot module.
 *
 * This is the only file outside the directory may import code from; everything else here is
 * internal (the module boundary rule in `eslint.config.mjs`). Its consumers are
 * `src/scripts/register-discord-commands.ts` and the isolation suite, which drives the cron against a
 * real database.
 */
export { commandDefinitions } from './commands';
export type { SlashCommandDefinition } from './commands/command.types';
export { DiscordRestClient } from './discord-rest';
export { ReminderService } from './reminder.service';
