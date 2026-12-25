import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Capability, GuildRole } from '@guild/shared/enums';

import {
  CapabilityGuard,
  JwtAuthGuard,
  TOKEN_TYPE,
  type AuditedRequest,
  type RequestActor,
} from '../../../common';
import {
  AUDIT_SELF_SERVICE_METADATA,
  type SelfServiceTarget,
} from '../../../common/audit/audit.decorators';
import { ACCESS_REQUIREMENT_METADATA } from '../../../common/decorators/require-access.decorator';
import { BondsController } from '../bonds.controller';
import type { BondsService } from '../bonds.service';

const USER: RequestActor = {
  sub: 'discord-1',
  role: GuildRole.MEMBER,
  type: TOKEN_TYPE.access,
  capabilities: [],
  grantedCommands: [],
};

describe('BondsController', () => {
  let bonds: {
    listOwn: jest.Mock;
    add: jest.Mock;
    remove: jest.Mock;
    listPairs: jest.Mock;
    listForMember: jest.Mock;
    change: jest.Mock;
  };
  let controller: BondsController;

  beforeEach(() => {
    bonds = {
      listOwn: jest.fn().mockResolvedValue([]),
      add: jest.fn().mockResolvedValue([]),
      remove: jest.fn().mockResolvedValue([]),
      listPairs: jest.fn().mockResolvedValue([]),
      listForMember: jest.fn().mockResolvedValue([]),
      change: jest.fn().mockResolvedValue([]),
    };
    controller = new BondsController(bonds as unknown as BondsService);
  });

  it('requires a signed-in user on every route', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, BondsController)).toContain(
      JwtAuthGuard,
    );
  });

  // The interceptor never records a GET, so only the two writes need the mark.
  it.each(['add', 'remove'] as const)(
    'keeps %s out of the audit log',
    (route) => {
      const handler = Object.getOwnPropertyDescriptor(
        BondsController.prototype,
        route,
      )?.value as object;

      expect(Reflect.hasMetadata(AUDIT_SELF_SERVICE_METADATA, handler)).toBe(
        true,
      );
    },
  );

  it('lets only the team builder read the Guild’s pairs, and only the active Guild’s', async () => {
    const handler = Object.getOwnPropertyDescriptor(
      BondsController.prototype,
      'listPairs',
    )?.value as object;

    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
      CapabilityGuard,
    );
    expect(Reflect.getMetadata(ACCESS_REQUIREMENT_METADATA, handler)).toEqual({
      kind: 'capability',
      capability: Capability.TEAM_BUILDER,
    });

    await controller.listPairs('giang-ho');

    expect(bonds.listPairs).toHaveBeenCalledWith('giang-ho');
  });

  it.each(['listForMember', 'changeForMember'] as const)(
    'guards %s with the MEMBERS Capability',
    (route) => {
      const handler = Object.getOwnPropertyDescriptor(
        BondsController.prototype,
        route,
      )?.value as object;

      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
        CapabilityGuard,
      );
      expect(Reflect.getMetadata(ACCESS_REQUIREMENT_METADATA, handler)).toEqual(
        { kind: 'capability', capability: Capability.MEMBERS },
      );
    },
  );

  it('passes the active Guild, the edited member and the caller on', async () => {
    const change = { add: ['char-2'], remove: ['char-3'] };

    await controller.listForMember('giang-ho', 'char-1', USER);
    await controller.changeForMember(
      'giang-ho',
      'char-1',
      change,
      USER,
      {} as AuditedRequest,
    );

    expect(bonds.listForMember).toHaveBeenCalledWith(
      'giang-ho',
      'char-1',
      USER,
    );
    expect(bonds.change).toHaveBeenCalledWith(
      'giang-ho',
      'char-1',
      change,
      USER,
      expect.any(Function),
    );
  });

  it('leaves the names before and after on the request for the audit log', async () => {
    const names = { before: [], after: ['Bình'] };
    bonds.change.mockImplementation((...args: unknown[]) => {
      (args[4] as (change: unknown) => void)(names);

      return Promise.resolve([]);
    });
    const request = {} as AuditedRequest;

    await controller.changeForMember(
      'giang-ho',
      'char-1',
      { add: ['char-2'], remove: [] },
      USER,
      request,
    );

    expect(request.auditChange).toEqual(names);
  });

  // Declaring on one's own row is declaring for oneself, which is not audited.
  it('leaves only a save on the caller’s own row out of the audit log', () => {
    const handler = Object.getOwnPropertyDescriptor(
      BondsController.prototype,
      'changeForMember',
    )?.value as object;
    const target = Reflect.getMetadata(
      AUDIT_SELF_SERVICE_METADATA,
      handler,
    ) as SelfServiceTarget;

    expect(target({ params: { id: 'char-1' } } as never)).toBe('char-1');
  });

  it('acts for the caller', async () => {
    await controller.listOwn(USER);
    await controller.add('char-2', USER);
    await controller.remove('char-3', USER);

    expect(bonds.listOwn).toHaveBeenCalledWith(USER);
    expect(bonds.add).toHaveBeenCalledWith(USER, ['char-2']);
    expect(bonds.remove).toHaveBeenCalledWith(USER, ['char-3']);
  });
});
