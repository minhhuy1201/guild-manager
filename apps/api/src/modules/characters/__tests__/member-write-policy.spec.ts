import { GuildRole } from '@guild/shared/enums';

import { memberWriteDenial } from '../member-write-policy';

const ROLES = Object.values(GuildRole);

/** Every `(target role or null, next role or undefined)` pair a write can carry. */
const WRITES: [GuildRole | null, GuildRole | undefined][] = [
  null,
  ...ROLES,
].flatMap((target) =>
  [undefined, ...ROLES].map(
    (next): [GuildRole | null, GuildRole | undefined] => [target, next],
  ),
);

/**
 * Ask the policy for one write.
 * @param actor - The role of who writes
 * @param target - The role of the row written, null when creating
 * @param next - The role sent, undefined when none
 * @returns Whether the write is allowed
 */
function allows(
  actor: GuildRole,
  target: GuildRole | null,
  next: GuildRole | undefined,
): boolean {
  return (
    memberWriteDenial(
      actor,
      target === null ? null : { role: target },
      next,
    ) === null
  );
}

/**
 * What the spec allows each role, written as a table so every pair is checked against it.
 * @param actor - The role of who writes
 * @param target - The role of the row written, null when creating
 * @param next - The role sent, undefined when none
 * @returns Whether the spec allows the write
 */
function expected(
  actor: GuildRole,
  target: GuildRole | null,
  next: GuildRole | undefined,
): boolean {
  const high = [GuildRole.ADMIN, GuildRole.GUILD_LEADER];
  switch (actor) {
    case GuildRole.ADMIN:
      return true;
    case GuildRole.GUILD_LEADER:
      return (
        (target === null || !high.includes(target)) &&
        (next === undefined || !high.includes(next))
      );
    case GuildRole.MANAGER:
      return (
        (target === null || target === GuildRole.MEMBER) && next === undefined
      );
    case GuildRole.MEMBER:
      return false;
  }
}

describe('memberWriteDenial', () => {
  describe.each(ROLES)('người làm %s', (actor) => {
    it.each(WRITES)('dòng %s, vai mới %s', (target, next) => {
      expect(allows(actor, target, next)).toBe(expected(actor, target, next));
    });
  });

  it('ADMIN làm mọi thứ, kể cả phong Đương Gia và sửa dòng ADMIN', () => {
    expect(
      allows(GuildRole.ADMIN, GuildRole.MEMBER, GuildRole.GUILD_LEADER),
    ).toBe(true);
    expect(allows(GuildRole.ADMIN, GuildRole.ADMIN, GuildRole.MEMBER)).toBe(
      true,
    );
  });

  it('Đương Gia đổi bang chúng thành Quản lý và ngược lại', () => {
    expect(
      allows(GuildRole.GUILD_LEADER, GuildRole.MEMBER, GuildRole.MANAGER),
    ).toBe(true);
    expect(
      allows(GuildRole.GUILD_LEADER, GuildRole.MANAGER, GuildRole.MEMBER),
    ).toBe(true);
  });

  it('Đương Gia không phong Đương Gia hay ADMIN, câu từ chối tiếng Việt', () => {
    expect(
      memberWriteDenial(
        GuildRole.GUILD_LEADER,
        { role: GuildRole.MEMBER },
        GuildRole.GUILD_LEADER,
      ),
    ).toBe('Chỉ ADMIN được phong hoặc bãi nhiệm Đương Gia và ADMIN.');
    expect(
      allows(GuildRole.GUILD_LEADER, GuildRole.MANAGER, GuildRole.ADMIN),
    ).toBe(false);
  });

  it('Đương Gia không động tới dòng ADMIN hay Đương Gia, kể cả chỉ sửa tên', () => {
    expect(
      memberWriteDenial(
        GuildRole.GUILD_LEADER,
        { role: GuildRole.ADMIN },
        undefined,
      ),
    ).toBe('Đương Gia không được sửa hay xoá hàng của ADMIN hay Đương Gia.');
    expect(
      allows(GuildRole.GUILD_LEADER, GuildRole.GUILD_LEADER, undefined),
    ).toBe(false);
  });

  it('Quản lý chỉ sửa dòng bang chúng, không đổi vai', () => {
    expect(
      memberWriteDenial(
        GuildRole.MANAGER,
        { role: GuildRole.MEMBER },
        GuildRole.MEMBER,
      ),
    ).toBe('Chỉ ADMIN và Đương Gia được đổi vai và quyền của thành viên.');
    expect(
      memberWriteDenial(
        GuildRole.MANAGER,
        { role: GuildRole.MANAGER },
        undefined,
      ),
    ).toBe(
      'Bạn chỉ được sửa thành viên thường, không sửa hàng của Quản lý, Đương Gia hay ADMIN.',
    );
  });

  it('thêm mới (không có dòng đích) mở cho mọi vai trừ bang chúng', () => {
    expect(allows(GuildRole.GUILD_LEADER, null, undefined)).toBe(true);
    expect(allows(GuildRole.MANAGER, null, undefined)).toBe(true);
    expect(allows(GuildRole.MEMBER, null, undefined)).toBe(false);
  });
});
