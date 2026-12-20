import { GuildClass, GuildRole } from '@guild/shared/enums';

import { resolveMembership, type MembershipInput } from '../membership';

const GIANG_HO_ROLE = 'role-giang-ho';
const LON_TON_ROLE = 'role-lon-ton';
const KIEM_ROLE = 'role-kiem';
const DAO_ROLE = 'role-dao';

const CLASS_ROLES = new Map<string, GuildClass>([
  [KIEM_ROLE, GuildClass.CUU_LINH],
  [DAO_ROLE, GuildClass.HUYEN_CO],
]);

/** Both Guilds linked, a plain member of the server holding the given roles. */
function input(overrides: Partial<MembershipInput> = {}): MembershipInput {
  return {
    member: { roleIds: [], nick: null },
    discordName: 'discord-name',
    guilds: [
      { id: 'giang-ho', discordRoleId: GIANG_HO_ROLE },
      { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
    ],
    classRoles: CLASS_ROLES,
    existing: null,
    isRescue: false,
    ...overrides,
  };
}

function holding(...roleIds: string[]): MembershipInput['member'] {
  return { roleIds, nick: null };
}

describe('resolveMembership', () => {
  it('lets a rescue admin in without reading any role', () => {
    expect(resolveMembership(input({ isRescue: true, member: null }))).toEqual({
      kind: 'rescue',
    });
  });

  it('refuses someone who is not in the server', () => {
    expect(resolveMembership(input({ member: null }))).toEqual({
      kind: 'refused',
      reason: 'khong-o-server',
    });
  });

  it('refuses an existing member who is not in the server', () => {
    expect(
      resolveMembership(
        input({
          member: null,
          existing: { guildId: 'giang-ho', role: GuildRole.MEMBER },
        }),
      ),
    ).toEqual({ kind: 'refused', reason: 'khong-o-server' });
  });

  describe('Admin', () => {
    const existing = { guildId: 'giang-ho', role: GuildRole.ADMIN };

    it('is never blocked by Guild roles', () => {
      expect(resolveMembership(input({ existing, member: holding() }))).toEqual(
        { kind: 'admin', syncClass: null },
      );
      expect(
        resolveMembership(
          input({ existing, member: holding(GIANG_HO_ROLE, LON_TON_ROLE) }),
        ),
      ).toEqual({ kind: 'admin', syncClass: null });
    });

    it('is not moved by the Guild role it holds', () => {
      expect(
        resolveMembership(input({ existing, member: holding(LON_TON_ROLE) })),
      ).toEqual({ kind: 'admin', syncClass: null });
    });

    it('still syncs the class', () => {
      expect(
        resolveMembership(input({ existing, member: holding(KIEM_ROLE) })),
      ).toEqual({ kind: 'admin', syncClass: GuildClass.CUU_LINH });
    });
  });

  describe('Guild roles', () => {
    it('refuses both Guild roles, even for an existing member', () => {
      const both = holding(GIANG_HO_ROLE, LON_TON_ROLE);

      expect(resolveMembership(input({ member: both }))).toEqual({
        kind: 'refused',
        reason: 'trung-role-bang',
      });
      expect(
        resolveMembership(
          input({
            member: both,
            existing: { guildId: 'giang-ho', role: GuildRole.MEMBER },
          }),
        ),
      ).toEqual({ kind: 'refused', reason: 'trung-role-bang' });
    });

    it('refuses no Guild role for someone new and for a member of a linked Guild', () => {
      const refusal = { kind: 'refused', reason: 'khong-thuoc-bang' };

      expect(resolveMembership(input())).toEqual(refusal);
      expect(
        resolveMembership(
          input({
            existing: { guildId: 'giang-ho', role: GuildRole.MEMBER },
          }),
        ),
      ).toEqual(refusal);
    });

    it('keeps a member of a Guild not linked to Discord signing in', () => {
      expect(
        resolveMembership(
          input({
            guilds: [
              { id: 'giang-ho', discordRoleId: null },
              { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
            ],
            existing: { guildId: 'giang-ho', role: GuildRole.MEMBER },
          }),
        ),
      ).toEqual({
        kind: 'member',
        guildId: 'giang-ho',
        moveFrom: null,
        syncClass: null,
      });
    });

    it('refuses someone new when their only linkable Guild is not linked', () => {
      expect(
        resolveMembership(
          input({
            guilds: [
              { id: 'giang-ho', discordRoleId: null },
              { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
            ],
          }),
        ),
      ).toEqual({ kind: 'refused', reason: 'khong-thuoc-bang' });
    });

    it('counts only Guilds linked to Discord', () => {
      // Nobody holds a role that does not exist, so a null role id never matches an empty id.
      expect(
        resolveMembership(
          input({
            guilds: [
              { id: 'giang-ho', discordRoleId: null },
              { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
            ],
            member: holding(LON_TON_ROLE),
          }),
        ),
      ).toMatchObject({ kind: 'register', guildId: 'lon-ton' });
    });
  });

  describe('existing member', () => {
    it('stays when the Guild role matches their Guild', () => {
      expect(
        resolveMembership(
          input({
            member: holding(GIANG_HO_ROLE),
            existing: { guildId: 'giang-ho', role: GuildRole.MEMBER },
          }),
        ),
      ).toEqual({
        kind: 'member',
        guildId: 'giang-ho',
        moveFrom: null,
        syncClass: null,
      });
    });

    it('moves to the Guild their role names', () => {
      expect(
        resolveMembership(
          input({
            member: holding(LON_TON_ROLE, KIEM_ROLE),
            existing: { guildId: 'giang-ho', role: GuildRole.MANAGER },
          }),
        ),
      ).toEqual({
        kind: 'member',
        guildId: 'lon-ton',
        moveFrom: 'giang-ho',
        syncClass: GuildClass.CUU_LINH,
      });
    });

    it('moves a member out of an unlinked Guild into a linked one', () => {
      expect(
        resolveMembership(
          input({
            guilds: [
              { id: 'giang-ho', discordRoleId: null },
              { id: 'lon-ton', discordRoleId: LON_TON_ROLE },
            ],
            member: holding(LON_TON_ROLE),
            existing: { guildId: 'giang-ho', role: GuildRole.MEMBER },
          }),
        ),
      ).toMatchObject({
        kind: 'member',
        guildId: 'lon-ton',
        moveFrom: 'giang-ho',
      });
    });
  });

  describe('class roles', () => {
    const existing = { guildId: 'giang-ho', role: GuildRole.MEMBER };

    it('overwrites the class when exactly one class role is held', () => {
      expect(
        resolveMembership(
          input({ existing, member: holding(GIANG_HO_ROLE, DAO_ROLE) }),
        ),
      ).toMatchObject({ syncClass: GuildClass.HUYEN_CO });
    });

    it('keeps the stored class for no class role or several', () => {
      expect(
        resolveMembership(input({ existing, member: holding(GIANG_HO_ROLE) })),
      ).toMatchObject({ syncClass: null });
      expect(
        resolveMembership(
          input({
            existing,
            member: holding(GIANG_HO_ROLE, KIEM_ROLE, DAO_ROLE),
          }),
        ),
      ).toMatchObject({ syncClass: null });
    });

    it('ignores roles that are neither a Guild nor a class', () => {
      expect(
        resolveMembership(
          input({ existing, member: holding(GIANG_HO_ROLE, 'role-other') }),
        ),
      ).toMatchObject({ kind: 'member', syncClass: null });
    });
  });

  describe('new player', () => {
    it('registers in the Guild the role names, prefilled with the nickname and class', () => {
      expect(
        resolveMembership(
          input({
            member: { roleIds: [LON_TON_ROLE, KIEM_ROLE], nick: 'Mèo Béo' },
          }),
        ),
      ).toEqual({
        kind: 'register',
        guildId: 'lon-ton',
        suggestedName: 'Mèo Béo',
        suggestedClass: GuildClass.CUU_LINH,
      });
    });

    it('prefills the Discord name when there is no nickname, and no class without one role', () => {
      expect(
        resolveMembership(input({ member: holding(GIANG_HO_ROLE) })),
      ).toEqual({
        kind: 'register',
        guildId: 'giang-ho',
        suggestedName: 'discord-name',
        suggestedClass: null,
      });
    });
  });
});
