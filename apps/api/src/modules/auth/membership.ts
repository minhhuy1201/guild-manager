import { GuildRole, type GuildClass } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import { AUTH_ERROR } from './auth.constant';

/** What the Discord server says about the signing-in user. */
export interface ServerMember {
  /** Ids of the roles the user holds in the server */
  roleIds: readonly string[];
  /** The user's server nickname, null when none is set */
  nick: string | null;
}

/** A Guild with the Discord role that marks its members; null = not linked to Discord yet. */
export interface LinkableGuild {
  id: GuildId;
  discordRoleId: string | null;
}

/** The member row the Discord ID already has, if any. */
export interface ExistingMember {
  guildId: GuildId;
  role: GuildRole;
}

export interface MembershipInput {
  /** null: the user is not in the Discord server */
  member: ServerMember | null;
  /** Discord username, the prefill when the server nickname is missing */
  discordName: string;
  guilds: readonly LinkableGuild[];
  /** Discord role id -> the class it stands for */
  classRoles: ReadonlyMap<string, GuildClass>;
  existing: ExistingMember | null;
  /** The Discord ID is on the rescue list */
  isRescue: boolean;
}

/** The codes `/dang-nhap` shows a sentence for, taken from the one table of auth error codes. */
export type RefusalReason =
  | typeof AUTH_ERROR.notMember
  | typeof AUTH_ERROR.duplicateGuildRole
  | typeof AUTH_ERROR.notInServer;

/** What signing in does for this user. */
export type Membership =
  | { kind: 'rescue' }
  | { kind: 'admin'; syncClass: GuildClass | null }
  | {
      kind: 'member';
      guildId: GuildId;
      /** The Guild to leave, null when the member stays where they are */
      moveFrom: GuildId | null;
      syncClass: GuildClass | null;
    }
  | {
      kind: 'register';
      guildId: GuildId;
      suggestedName: string;
      suggestedClass: GuildClass | null;
    }
  | { kind: 'refused'; reason: RefusalReason };

/**
 * Decide what a sign-in does, from the Discord roles alone. Every rule of docs/specs/federation.md
 * "Đăng nhập" lives here, so the service only fetches the inputs and carries the verdict out.
 * @param input - The server member, the Guilds, the class roles and the existing row
 * @returns The verdict
 */
export function resolveMembership(input: MembershipInput): Membership {
  if (input.isRescue) return { kind: 'rescue' };

  const { member, existing } = input;
  if (!member) return refused(AUTH_ERROR.notInServer);

  const syncClass = classHeldBy(member.roleIds, input.classRoles);

  if (existing?.role === GuildRole.ADMIN) return { kind: 'admin', syncClass };

  const held = guildsMarkedBy(member.roleIds, input.guilds);
  if (held.length > 1) return refused(AUTH_ERROR.duplicateGuildRole);

  const [target] = held;
  if (!target) return resolveWithoutGuildRole(input, syncClass);

  if (existing) {
    return {
      kind: 'member',
      guildId: target.id,
      moveFrom: existing.guildId === target.id ? null : existing.guildId,
      syncClass,
    };
  }

  return {
    kind: 'register',
    guildId: target.id,
    suggestedName: member.nick ?? input.discordName,
    suggestedClass: syncClass,
  };
}

/**
 * The Guilds whose member role is among the held ones.
 * @param roleIds - Roles the user holds
 * @param guilds - The Guilds with their role; an unlinked one never matches
 * @returns The matching Guilds
 */
export function guildsMarkedBy(
  roleIds: readonly string[],
  guilds: readonly LinkableGuild[],
): LinkableGuild[] {
  return guilds.filter(
    (guild) =>
      guild.discordRoleId !== null && roleIds.includes(guild.discordRoleId),
  );
}

/**
 * No Guild role held: only a member whose own Guild is not linked to Discord yet gets in, so the
 * release that adds role ids does not lock the existing Guild out before an Admin fills them in.
 * @param input - The sign-in inputs
 * @param syncClass - The class the held class roles settle on
 * @returns The member's verdict, or a refusal
 */
function resolveWithoutGuildRole(
  input: MembershipInput,
  syncClass: GuildClass | null,
): Membership {
  const { existing } = input;
  const home = input.guilds.find((guild) => guild.id === existing?.guildId);

  if (existing && home?.discordRoleId === null) {
    return {
      kind: 'member',
      guildId: existing.guildId,
      moveFrom: null,
      syncClass,
    };
  }

  return refused(AUTH_ERROR.notMember);
}

/**
 * The class the held roles stand for. Shared by sign-in and the bot's welcome.
 * @param roleIds - Roles the user holds
 * @param classRoles - Discord role id -> class
 * @returns The class when exactly one class role is held; null for none or several, which leaves the
 * stored class to decide
 */
export function classHeldBy(
  roleIds: readonly string[],
  classRoles: ReadonlyMap<string, GuildClass>,
): GuildClass | null {
  const classes = new Set(
    roleIds.flatMap((id) => {
      const guildClass = classRoles.get(id);

      return guildClass ? [guildClass] : [];
    }),
  );
  const [only] = classes;

  return classes.size === 1 && only ? only : null;
}

/**
 * @param reason - Why the sign-in is turned away
 * @returns The refusal verdict
 */
function refused(reason: RefusalReason): Membership {
  return { kind: 'refused', reason };
}
