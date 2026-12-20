import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { GuildId } from '@guild/shared/schemas';

import { CronSecretGuard } from './cron.guard';
import { ReminderService, type ReminderOutcome } from './reminder.service';

/**
 * The scheduled attendance reminder.
 *
 * Separate from `DiscordBotController` because that one verifies Discord's Ed25519 signature on
 * every request and this one verifies a shared secret — two authentication schemes cannot share a
 * class-level guard. It stays inside this module all the same: the only thing it does is send
 * Discord messages, and everything it calls lives here.
 *
 * Excluded from Swagger: it is not part of the api ↔ web contract.
 */
@ApiExcludeController()
@Controller('cron')
@UseGuards(CronSecretGuard)
export class ReminderController {
  constructor(private readonly reminders: ReminderService) {}

  /**
   * Run the reminder once.
   *
   * `GET` because Vercel Cron only ever issues GET requests. It is not side-effect free, which is
   * the one place this endpoint departs from what the verb implies — the schedule, not the verb, is
   * what decides it runs.
   *
   * The body is not run through `verifyResponse`: this shape is internal to the job, never part of
   * the api ↔ web contract that `packages/shared` owns, and the caller ignores it.
   *
   * The body carries the outcome, including who could not be reached, so the Vercel log shows what
   * a quiet morning did without reading Discord.
   *
   * A run that threw, or left someone without their reminder, also posts in the admin channel; a
   * thrown error still fails the request so Vercel records it.
   *
   * Always the `today` scope: the schedule is the daily rule, and only an admin asking by hand may
   * reach further ahead.
   *
   * @returns What each Guild's run did by Guild id, wrapped as `{ data }` by the transform interceptor
   */
  @Get('attendance-reminder')
  run(): Promise<Record<GuildId, ReminderOutcome>> {
    return this.reminders.runScheduled();
  }
}
