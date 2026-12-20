import type { INestApplication } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { GuildRole } from '@guild/shared/enums';

import {
  ActorLookup,
  AuditInterceptor,
  AuditSink,
  GuildDirectory,
  JwtAuthGuard,
  TOKEN_TYPE,
} from '../../../common';
import { LeaveController } from '../leave.controller';
import { LeaveService } from '../leave.service';

const SECRET = 'test-secret-with-enough-length-0123456789';
const OWN_CHARACTER = 'manager-char';
const OTHER_CHARACTER = 'member-char';

/**
 * Cancels over real HTTP with the real guard and audit interceptor, signed in as a Manager: a
 * Manager cancelling their own leave is self-service and unlogged, cancelling another's is logged.
 */
describe('POST /leaves/:id/cancel audit', () => {
  let app: INestApplication;
  let baseUrl: string;
  let jwt: JwtService;
  const record = jest.fn();
  const leaves = { cancel: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [LeaveController],
      providers: [
        JwtAuthGuard,
        { provide: LeaveService, useValue: leaves },
        {
          provide: ActorLookup,
          useValue: {
            current: jest.fn().mockResolvedValue({
              role: GuildRole.MANAGER,
              homeGuildId: 'giang-ho',
              memberId: OWN_CHARACTER,
              capabilities: [],
              grantedCommands: [],
            }),
          },
        },
        {
          provide: GuildDirectory,
          useValue: { ids: () => Promise.resolve(['giang-ho']) },
        },
        { provide: AuditSink, useValue: { record } },
        { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
      ],
    }).compile();

    jwt = moduleRef.get(JwtService);
    app = moduleRef.createNestApplication();
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    record.mockReset().mockResolvedValue(undefined);
  });

  /**
   * Cancel a leave as the Manager, whose leave belongs to `leaveOwner`.
   * @param leaveOwner - Character the leave belongs to
   * @returns The response status
   */
  async function cancelLeaveOf(leaveOwner: string): Promise<number> {
    leaves.cancel.mockImplementation(
      (
        _guild: string,
        _id: string,
        _actor: unknown,
        report: (characterId: string) => void,
      ) => {
        report(leaveOwner);

        return Promise.resolve({ id: 'l1' });
      },
    );
    const token = await jwt.signAsync({
      sub: 'manager-discord-id',
      role: GuildRole.MANAGER,
      type: TOKEN_TYPE.access,
    });
    const response = await fetch(`${baseUrl}/leaves/l1/cancel`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });

    return response.status;
  }

  it('writes no entry when a Manager cancels their own leave', async () => {
    expect(await cancelLeaveOf(OWN_CHARACTER)).toBe(201);
    expect(record).not.toHaveBeenCalled();
  });

  it('writes one entry when a Manager cancels somebody else’s leave', async () => {
    expect(await cancelLeaveOf(OTHER_CHARACTER)).toBe(201);
    expect(record).toHaveBeenCalledTimes(1);
  });
});
