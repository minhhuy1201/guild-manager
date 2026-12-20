import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditResult, AuditSource, GuildRole } from '@guild/shared/enums';
import { firstValueFrom, of } from 'rxjs';

import {
  AUDIT_FEDERATION_METADATA,
  AUDIT_SELF_SERVICE_METADATA,
  characterIdOf,
} from '../audit.decorators';
import { AuditInterceptor } from '../audit.interceptor';
import type { AuditEntryInput, AuditSink } from '../audit-sink';

interface Case {
  method?: string;
  role?: GuildRole;
  signedIn?: boolean;
  metadata?: Record<string, unknown>;
  body?: unknown;
  auditChange?: unknown;
}

/**
 * Run the interceptor over one request and collect what it recorded.
 * @param options - The request and the route's metadata
 * @returns The entries written and the handler's result
 */
async function run(
  options: Case,
): Promise<{ recorded: AuditEntryInput[]; value: unknown }> {
  const recorded: AuditEntryInput[] = [];
  const sink: AuditSink = {
    record: (entry) => {
      recorded.push(entry);

      return Promise.resolve();
    },
  };
  const request = {
    method: options.method ?? 'PATCH',
    route: { path: '/api/characters/:id' },
    params: { id: 'meo-1' },
    body: options.body ?? { name: 'X' },
    auditChange: options.auditChange,
    user:
      options.signedIn === false
        ? undefined
        : {
            sub: '111111111111111111',
            role: options.role ?? GuildRole.GUILD_LEADER,
            memberId: 'leader-1',
            guildId: 'giang-ho',
          },
  };
  const handler = () => undefined;
  const reflector = {
    get: (key: string) => options.metadata?.[key],
  } as unknown as Reflector;
  const context = {
    getType: () => 'http',
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of('ok') };

  const value = await firstValueFrom(
    new AuditInterceptor(sink, reflector).intercept(context, next),
  );

  return { recorded, value };
}

describe('AuditInterceptor', () => {
  it('ghi thao tác ghi thành công của Đương Gia, kèm route, đối tượng, bang và dữ liệu', async () => {
    const { recorded, value } = await run({});

    expect(value).toBe('ok');
    expect(recorded).toEqual([
      {
        actor: {
          discordId: '111111111111111111',
          role: GuildRole.GUILD_LEADER,
          memberId: 'leader-1',
        },
        guildId: 'giang-ho',
        source: AuditSource.WEB,
        action: 'PATCH /api/characters/:id',
        targetId: 'meo-1',
        payload: { name: 'X' },
        change: undefined,
        result: AuditResult.SUCCESS,
      },
    ]);
  });

  it.each([GuildRole.ADMIN, GuildRole.MANAGER])(
    'ghi cả role %s',
    async (role) => {
      expect((await run({ role })).recorded).toHaveLength(1);
    },
  );

  it('mang theo trước và sau của thay đổi thành viên', async () => {
    const change = { before: null, after: null };

    expect((await run({ auditChange: change })).recorded[0].change).toBe(
      change,
    );
  });

  it('không ghi GET, Member, hay người chưa đăng nhập', async () => {
    expect((await run({ method: 'GET' })).recorded).toEqual([]);
    expect((await run({ role: GuildRole.MEMBER })).recorded).toEqual([]);
    expect((await run({ signedIn: false })).recorded).toEqual([]);
  });

  describe('route tự phục vụ', () => {
    const selfService = (target: unknown) => ({
      [AUDIT_SELF_SERVICE_METADATA]: target,
    });

    it('bỏ qua khi luôn là chính mình', async () => {
      const { recorded } = await run({
        metadata: selfService(() => undefined),
      });

      expect(recorded).toEqual([]);
    });

    it('bỏ qua khi đối tượng là chính người gọi', async () => {
      const { recorded } = await run({
        metadata: selfService(characterIdOf),
        body: { characterId: 'leader-1' },
      });

      expect(recorded).toEqual([]);
    });

    it('ghi khi tác động lên người khác', async () => {
      const { recorded } = await run({
        metadata: selfService(characterIdOf),
        body: { characterId: 'meo-2' },
      });

      expect(recorded).toHaveLength(1);
    });
  });

  it('route cấp liên đoàn ghi bang null', async () => {
    const { recorded } = await run({
      metadata: { [AUDIT_FEDERATION_METADATA]: true },
    });

    expect(recorded[0].guildId).toBeNull();
  });
});
