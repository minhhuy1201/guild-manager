import type { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Capability, GuildClass, GuildRole } from '@guild/shared/enums';

import { GUILD_HEADER } from '@guild/shared/schemas';

import {
  ActorLookup,
  Clock,
  GuildDirectory,
  JwtAuthGuard,
  TOKEN_TYPE,
} from '../../../common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditService } from '../../audit/audit.public';
import { GuildsService } from '../../guilds/guilds.public';
import { CharactersController } from '../characters.controller';
import { CharactersService } from '../characters.service';

const SECRET = 'test-secret-with-enough-length-0123456789';

/** A Character row as Prisma returns it, in the given role. */
function rowWith(role: GuildRole) {
  return {
    id: 'meo-beo-k7ma3x',
    name: 'Mèo Béo',
    guildClass: GuildClass.CUU_LINH,
    guildId: 'giang-ho',
    discordId: null,
    discordUsername: null,
    discordAvatar: null,
    lastLoginAt: null,
    role,
    capabilities: [],
    grantedCommands: [],
  };
}

/**
 * Walks the member routes over real HTTP with the real guards and the real member service, signed
 * in as a Manager who holds the members Capability.
 */
describe('member routes as a Manager with the members Capability', () => {
  let app: INestApplication;
  let baseUrl: string;
  let jwt: JwtService;
  const prisma = {
    character: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  const lookup = jest.fn();
  const guilds = { ids: () => Promise.resolve(['giang-ho', 'lon-ton']) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [CharactersController],
      providers: [
        JwtAuthGuard,
        CharactersService,
        { provide: PrismaService, useValue: prisma },
        { provide: ActorLookup, useValue: { current: lookup } },
        { provide: GuildDirectory, useValue: guilds },
        { provide: GuildsService, useValue: guilds },
        { provide: Clock, useValue: { now: () => new Date() } },
        { provide: AuditService, useValue: { record: jest.fn() } },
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
    jest.resetAllMocks();
    lookup.mockResolvedValue({
      role: GuildRole.MANAGER,
      homeGuildId: 'giang-ho',
      capabilities: [Capability.MEMBERS],
      grantedCommands: [],
    });
    prisma.character.findMany.mockResolvedValue([]);
    prisma.character.create.mockResolvedValue(rowWith(GuildRole.MEMBER));
    prisma.character.update.mockResolvedValue(rowWith(GuildRole.MEMBER));
    prisma.character.delete.mockResolvedValue(rowWith(GuildRole.MEMBER));
  });

  /**
   * Send a request signed in as the Manager.
   * @param method - HTTP method
   * @param path - Path under the controller
   * @param body - JSON body, if any
   * @param tokenRole - Role the access token carries, which the lookup may contradict
   * @param guildHeader - Active-Guild header to send, if any
   * @returns The response status
   */
  async function asManager(
    method: string,
    path: string,
    body?: object,
    tokenRole: GuildRole = GuildRole.MANAGER,
    guildHeader?: string,
  ): Promise<number> {
    const token = await jwt.signAsync({
      sub: 'manager-discord-id',
      role: tokenRole,
      type: TOKEN_TYPE.access,
    });
    const response = await fetch(`${baseUrl}/characters${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        ...(guildHeader && { [GUILD_HEADER]: guildHeader }),
      },
      body: body && JSON.stringify(body),
    });

    return response.status;
  }

  it('thêm thành viên mới, vai luôn là Member dù body gửi vai khác', async () => {
    const status = await asManager('POST', '', {
      name: 'Mèo Mới',
      guildClass: GuildClass.THIET_Y,
      role: GuildRole.ADMIN,
    });

    expect(status).toBe(201);
    const [[args]] = prisma.character.create.mock.calls as [
      [{ data: Record<string, unknown> }],
    ];
    expect(args.data).not.toHaveProperty('role');
  });

  it('sửa tên của một Member', async () => {
    prisma.character.findUnique.mockResolvedValue(rowWith(GuildRole.MEMBER));

    expect(await asManager('PATCH', '/m1', { name: 'Mèo Mập' })).toBe(200);
  });

  it.each([GuildRole.MANAGER, GuildRole.ADMIN])(
    'sửa hàng của %s bị 403',
    async (role) => {
      prisma.character.findUnique.mockResolvedValue(rowWith(role));

      expect(await asManager('PATCH', '/m1', { name: 'Mèo Mập' })).toBe(403);
      expect(prisma.character.update).not.toHaveBeenCalled();
    },
  );

  it('đổi vai hay Grant bị 403, kể cả cho chính mình', async () => {
    prisma.character.findUnique.mockResolvedValue(rowWith(GuildRole.MEMBER));

    expect(await asManager('PATCH', '/m1', { role: GuildRole.MANAGER })).toBe(
      403,
    );
    expect(
      await asManager('PATCH', '/m1', { capabilities: [Capability.MEMBERS] }),
    ).toBe(403);
    expect(prisma.character.update).not.toHaveBeenCalled();
  });

  it('xóa bất kỳ ai bị 403, kể cả một Member', async () => {
    prisma.character.findUnique.mockResolvedValue(rowWith(GuildRole.MEMBER));

    expect(await asManager('DELETE', '/m1')).toBe(403);
    expect(prisma.character.delete).not.toHaveBeenCalled();
  });

  it('mất Capability thành viên thì cả danh sách lẫn thao tác đều 403', async () => {
    lookup.mockResolvedValue({
      role: GuildRole.MANAGER,
      capabilities: [],
      homeGuildId: 'giang-ho',
      grantedCommands: [],
    });

    expect(await asManager('GET', '')).toBe(403);
    expect(
      await asManager('POST', '', {
        name: 'X',
        guildClass: GuildClass.THIET_Y,
      }),
    ).toBe(403);
  });

  it('token Admin cũ mà hàng giờ là Quản lý thì không còn xoá được ai', async () => {
    // The token still says ADMIN; the database says this person was demoted.
    prisma.character.findUnique.mockResolvedValue(rowWith(GuildRole.MEMBER));

    expect(await asManager('DELETE', '/m1', undefined, GuildRole.ADMIN)).toBe(
      403,
    );
    expect(prisma.character.delete).not.toHaveBeenCalled();
  });

  it('token Admin cũ mà hàng giờ là Quản lý cũng không đổi được vai ai', async () => {
    prisma.character.findUnique.mockResolvedValue(rowWith(GuildRole.MEMBER));

    expect(
      await asManager(
        'PATCH',
        '/m1',
        { role: GuildRole.ADMIN },
        GuildRole.ADMIN,
      ),
    ).toBe(403);
  });

  it('danh sách chỉ lấy thành viên của bang mình, dù gửi header bang khác', async () => {
    const status = await asManager(
      'GET',
      '',
      undefined,
      GuildRole.MANAGER,
      'lon-ton',
    );

    expect(status).toBe(200);
    expect(prisma.character.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { guildId: 'giang-ho' } }),
    );
  });

  it('thêm mới vào bang của mình', async () => {
    await asManager('POST', '', {
      name: 'Mèo Mới',
      guildClass: GuildClass.THIET_Y,
    });

    const [[args]] = prisma.character.create.mock.calls as [
      [{ data: Record<string, unknown> }],
    ];
    expect(args.data.guildId).toBe('giang-ho');
  });

  it('sửa thành viên của bang khác trả 404', async () => {
    prisma.character.findUnique.mockResolvedValue(null);

    expect(await asManager('PATCH', '/m1', { name: 'Mèo Mập' })).toBe(404);
    expect(prisma.character.update).not.toHaveBeenCalled();
  });

  it('đổi bang của thành viên bị 403: chỉ ADMIN sửa ô bang', async () => {
    prisma.character.findUnique.mockResolvedValue(rowWith(GuildRole.MEMBER));

    expect(await asManager('PATCH', '/m1', { guildId: 'lon-ton' })).toBe(403);
    expect(prisma.character.update).not.toHaveBeenCalled();
  });

  describe('ADMIN chọn bang qua header', () => {
    beforeEach(() => {
      lookup.mockResolvedValue({
        role: GuildRole.ADMIN,
        homeGuildId: 'giang-ho',
        capabilities: [],
        grantedCommands: [],
      });
    });

    it('danh sách theo bang trong header', async () => {
      const status = await asManager(
        'GET',
        '',
        undefined,
        GuildRole.ADMIN,
        'lon-ton',
      );

      expect(status).toBe(200);
      expect(prisma.character.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { guildId: 'lon-ton' } }),
      );
    });

    it('xoá thành viên của bang khác bang đang chọn trả 404', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      const status = await asManager(
        'DELETE',
        '/m1',
        undefined,
        GuildRole.ADMIN,
        'lon-ton',
      );

      expect(status).toBe(404);
      expect(prisma.character.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'm1', guildId: 'lon-ton' } }),
      );
      expect(prisma.character.delete).not.toHaveBeenCalled();
    });

    it('header là bang không tồn tại trả 400', async () => {
      const status = await asManager(
        'GET',
        '',
        undefined,
        GuildRole.ADMIN,
        'bang-la',
      );

      expect(status).toBe(400);
    });
  });
});
