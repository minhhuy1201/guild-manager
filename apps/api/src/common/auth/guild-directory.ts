import type { GuildId } from '@guild/shared/schemas';

/**
 * Where `JwtAuthGuard` reads which Guilds exist, to check an Admin's requested Guild.
 *
 * An abstract class so it doubles as the injection token, for the same reason as `ActorLookup`:
 * `common/` may not import the module that owns the Guild table, so that module provides it.
 */
export abstract class GuildDirectory {
  /**
   * Every Guild id.
   * @returns The ids of the Guild rows
   */
  abstract ids(): Promise<readonly GuildId[]>;
}
