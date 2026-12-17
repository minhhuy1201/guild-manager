import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Capability, GuildRole } from '@guild/shared/enums';

import { CurrentMember } from '../../decorators/current-member.decorator';
import { MemberGuard } from '../member.guard';

/**
 * An execution context whose request carries the given user.
 * @param user - What `request.user` holds
 * @returns The context
 */
function contextOf(user: object | undefined): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('MemberGuard', () => {
  const guard = new MemberGuard();

  it('người còn hàng thành viên đi qua', () => {
    expect(
      guard.canActivate(
        contextOf({ memberId: 'char-1', role: GuildRole.MEMBER }),
      ),
    ).toBe(true);
  });

  it('người đã rời guild (memberId null) bị 403', () => {
    expect(() =>
      guard.canActivate(contextOf({ memberId: null, role: GuildRole.MEMBER })),
    ).toThrow(ForbiddenException);
  });

  it('Admin cứu hộ không có hàng bị 403', () => {
    expect(() =>
      guard.canActivate(contextOf({ memberId: null, role: GuildRole.ADMIN })),
    ).toThrow(ForbiddenException);
  });

  it('request chưa qua JwtAuthGuard bị 403', () => {
    expect(() => guard.canActivate(contextOf(undefined))).toThrow(
      ForbiddenException,
    );
  });
});

describe('@CurrentMember()', () => {
  /**
   * Run the decorator's factory against a context.
   * @param user - What `request.user` holds
   * @returns What a handler parameter would receive
   */
  function read(user: object | undefined): unknown {
    class Host {
      handler(@CurrentMember() member: unknown): unknown {
        return member;
      }
    }
    const meta = Reflect.getMetadata(
      '__routeArguments__',
      Host,
      'handler',
    ) as Record<
      string,
      { factory: (d: unknown, c: ExecutionContext) => unknown }
    >;
    const entry = Object.values(meta)[0];

    return entry.factory(undefined, contextOf(user));
  }

  it('trả { memberId, role, capabilities } đọc từ request', () => {
    expect(
      read({
        memberId: 'char-1',
        role: GuildRole.MANAGER,
        sub: 'x',
        capabilities: [Capability.POV],
        grantedCommands: [],
      }),
    ).toEqual({
      memberId: 'char-1',
      role: GuildRole.MANAGER,
      capabilities: [Capability.POV],
    });
  });

  it('ném lỗi khi MemberGuard chưa chạy', () => {
    expect(() => read({ memberId: null, role: GuildRole.MEMBER })).toThrow(
      'MemberGuard',
    );
  });
});
