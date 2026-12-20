import { GUARDS_METADATA } from '@nestjs/common/constants';
import { GuildRole } from '@guild/shared/enums';

import {
  JwtAuthGuard,
  TOKEN_TYPE,
  type AuditedRequest,
  type RequestActor,
} from '../../../common';
import { LeaveController } from '../leave.controller';
import type { LeaveService } from '../leave.service';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

const USER: RequestActor = {
  sub: 'discord-1',
  role: GuildRole.MEMBER,
  type: TOKEN_TYPE.access,
  capabilities: [],
  grantedCommands: [],
};

describe('LeaveController', () => {
  let leaves: { listActive: jest.Mock; create: jest.Mock; cancel: jest.Mock };
  let controller: LeaveController;

  beforeEach(() => {
    leaves = {
      listActive: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'l1' }),
      cancel: jest.fn().mockResolvedValue({ id: 'l1' }),
    };
    controller = new LeaveController(leaves as unknown as LeaveService);
  });

  it('requires a signed-in user on every route', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, LeaveController)).toContain(
      JwtAuthGuard,
    );
  });

  it('lists through the service', async () => {
    await controller.list(GUILD);

    expect(leaves.listActive).toHaveBeenCalledWith(GUILD);
  });

  it('creates for the caller', async () => {
    const body = {
      characterId: 'c1',
      startDate: '2026-10-05',
      endDate: '2026-10-06',
    };

    await controller.create(GUILD, body, USER);

    expect(leaves.create).toHaveBeenCalledWith(GUILD, body, USER);
  });

  it('cancels by id for the caller', async () => {
    await controller.cancel(GUILD, 'l1', USER, {} as AuditedRequest);

    expect(leaves.cancel).toHaveBeenCalledWith(
      GUILD,
      'l1',
      USER,
      expect.any(Function),
    );
  });

  it('leaves the leave’s member on the request for the audit interceptor', async () => {
    const request = {} as AuditedRequest;
    leaves.cancel.mockImplementation(
      (
        _g: string,
        _i: string,
        _u: RequestActor,
        report: (id: string) => void,
      ) => {
        report('char-9');

        return Promise.resolve({ id: 'l1' });
      },
    );

    await controller.cancel(GUILD, 'l1', USER, request);

    expect(request.auditTargetId).toBe('char-9');
  });
});
