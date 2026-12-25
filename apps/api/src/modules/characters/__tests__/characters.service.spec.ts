import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  Capability,
  GrantableCommand,
  GuildClass,
  GuildRole,
} from '@guild/shared/enums';

import {
  TOKEN_TYPE,
  type AuditEntryInput,
  type JwtPayload,
} from '../../../common';

import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import type { GuildsService } from '../../guilds/guilds.public';
import type { AuditService } from '../../audit/audit.public';
import { CharactersService } from '../characters.service';

/** The active Guild of every call below. */
const GUILD = 'giang-ho';

/** The moment the service's clock reads. */
const NOW = new Date('2026-08-24T10:00:00.000Z');

/** A Character row as Prisma returns it. */
const ROW = {
  id: 'meo-beo-k7ma3x',
  name: 'Mèo Béo',
  guildClass: GuildClass.CUU_LINH,
  guildId: GUILD,
  discordId: null,
  discordUsername: null,
  lastLoginAt: null,
  role: GuildRole.MEMBER,
  capabilities: [] as Capability[],
  grantedCommands: [] as GrantableCommand[],
  createdAt: new Date(),
  updatedAt: new Date(),
};

/** A member as the admin screen sees it — the shape list/create/update return. */
const MEMBER = {
  id: ROW.id,
  name: ROW.name,
  guildClass: ROW.guildClass,
  guildId: GUILD,
  discordId: null,
  discordUsername: null,
  lastLoginAt: null,
  role: GuildRole.MEMBER,
  capabilities: [],
  grantedCommands: [],
};

/**
 * The caller of an update.
 * @param role - Role the caller's token carries
 * @returns The verified payload JwtAuthGuard would attach
 */
function callerOf(role: GuildRole): JwtPayload {
  return { sub: 'caller-discord-id', role, type: TOKEN_TYPE.access };
}

const ADMIN = callerOf(GuildRole.ADMIN);
const MANAGER = callerOf(GuildRole.MANAGER);

/** Prisma's primary-key conflict error. */
const UNIQUE_VIOLATION = Object.assign(new Error('Unique constraint failed'), {
  code: 'P2002',
});

/**
 * Prisma's conflict error on the discordId column — a different fix from an id collision.
 *
 * Copied from what Prisma 7 actually throws through the driver adapter, not hand-shaped: the older
 * `meta.target` array is gone, and building the double from memory is how this stayed green while
 * `POST /characters` answered 500 in production.
 */
const DISCORD_ID_VIOLATION = Object.assign(
  new Error('Unique constraint failed'),
  {
    code: 'P2002',
    meta: {
      driverAdapterError: {
        name: 'DriverAdapterError',
        cause: {
          originalCode: '23505',
          originalMessage:
            'duplicate key value violates unique constraint "Character_discordId_key"',
          kind: 'UniqueConstraintViolation',
          constraint: { index: 'Character_discordId_key' },
          table: 'Character',
        },
      },
      modelName: 'Character',
    },
  },
);

/** A different Prisma error — the service must let it surface, not swallow it. */
const OTHER_ERROR = Object.assign(new Error('Connection lost'), {
  code: 'P1001',
});

/** Argument of `prisma.character.create` — declared so reading mock.calls does not leak `any`. */
interface CreateArgs {
  data: {
    id: string;
    name: string;
    guildClass: GuildClass;
    discordId: string | null;
  };
}

/** Argument of `prisma.character.update`. */
interface UpdateArgs {
  where: { id: string; guildId?: string };
  data: {
    guildId?: string;
    name?: string;
    guildClass?: GuildClass;
    role?: GuildRole;
    capabilities?: Capability[];
    grantedCommands?: GrantableCommand[];
  };
}

describe('CharactersService', () => {
  let service: CharactersService;
  let prisma: {
    character: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      count: jest.Mock;
      create: jest.Mock<Promise<typeof ROW>, [CreateArgs]>;
      update: jest.Mock<Promise<typeof ROW>, [UpdateArgs]>;
      delete: jest.Mock;
    };
    formationSlot: { deleteMany: jest.Mock; updateMany: jest.Mock };
    battleSession: { findMany: jest.Mock; update: jest.Mock };
    $queryRaw: jest.Mock;
    $executeRaw: jest.Mock;
    $transaction: jest.Mock;
  };
  let guilds: { ids: jest.Mock; classOfRole: jest.Mock };
  let audit: { record: jest.Mock };

  beforeEach(() => {
    prisma = {
      character: {
        findMany: jest.fn().mockResolvedValue([ROW]),
        findUnique: jest.fn().mockResolvedValue(ROW),
        // Nobody else is an admin unless a test says so — the safe default for a guard that
        // counts what is left.
        count: jest.fn().mockResolvedValue(0),
        create: jest
          .fn<Promise<typeof ROW>, [CreateArgs]>()
          .mockResolvedValue(ROW),
        update: jest
          .fn<Promise<typeof ROW>, [UpdateArgs]>()
          .mockResolvedValue(ROW),
        delete: jest.fn().mockResolvedValue(ROW),
      },
      formationSlot: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      battleSession: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $executeRaw: jest.fn().mockResolvedValue(1),
      // An interactive transaction hands the callback a client; here it is the same double, which
      // is what makes "the admin count, the slot cleanup and the delete see one state" observable
      // in a unit test.
      $transaction: jest.fn((run: (client: unknown) => unknown) => run(prisma)),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    guilds = {
      ids: jest.fn().mockResolvedValue([GUILD, 'lon-ton']),
      classOfRole: jest.fn().mockResolvedValue(new Map()),
    };
    service = new CharactersService(
      prisma as unknown as PrismaService,
      guilds as unknown as GuildsService,
      { now: () => NOW },
      audit as unknown as AuditService,
    );
  });

  describe('list', () => {
    it('trả về danh sách sắp theo tên', async () => {
      const members = await service.list(GUILD);

      expect(prisma.character.findMany).toHaveBeenCalledWith({
        where: { guildId: GUILD },
        orderBy: { name: 'asc' },
      });
      expect(members).toEqual([MEMBER]);
    });
  });

  describe('bang đang chọn', () => {
    it('thêm mới thì thành viên vào bang đang chọn', async () => {
      await service.create('lon-ton', {
        name: 'Mèo Béo',
        guildClass: GuildClass.CUU_LINH,
      });

      const { data } = prisma.character.create.mock.calls[0][0];
      expect(data).toMatchObject({ guildId: 'lon-ton' });
    });

    it('sửa chỉ đọc và ghi hàng thuộc bang đang chọn', async () => {
      await service.update('lon-ton', ROW.id, { name: 'Mèo Mập' }, ADMIN);

      expect(prisma.character.findUnique).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: 'lon-ton' },
      });
      expect(prisma.character.update.mock.calls[0][0].where).toMatchObject({
        id: ROW.id,
        guildId: 'lon-ton',
      });
    });

    it('sửa hàng của bang khác (không đọc thấy trong bang đang chọn) trả 404', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      await expect(
        service.update('lon-ton', ROW.id, { name: 'X' }, ADMIN),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('xoá hàng của bang khác trả 404 và không xoá gì', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      await expect(service.remove('lon-ton', ROW.id, ADMIN)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.character.findUnique).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: 'lon-ton' },
      });
      expect(prisma.character.delete).not.toHaveBeenCalled();
    });

    it('ADMIN chuyển thành viên sang bang khác qua moveToGuild, không ghi bang trong write thường', async () => {
      await service.update(
        GUILD,
        ROW.id,
        { name: 'Mèo Mới', guildId: 'lon-ton' },
        ADMIN,
      );

      const [write, move] = prisma.character.update.mock.calls;
      expect(write[0].data).toEqual({ name: 'Mèo Mới' });
      expect(move[0]).toEqual({
        where: { id: ROW.id },
        data: {
          guildId: 'lon-ton',
          role: GuildRole.MEMBER,
          capabilities: [],
          grantedCommands: [],
        },
      });
    });

    it('ADMIN chuyển bang: bang đích có dòng nhật ký riêng, bang nguồn dùng dòng của request', async () => {
      // Reads in order: the member in the active Guild, then inside the move.
      prisma.character.findUnique
        .mockResolvedValueOnce(ROW)
        .mockResolvedValueOnce(ROW);
      // Writes in order: the field edit, then the move; both in one transaction.
      prisma.character.update
        .mockResolvedValueOnce(ROW)
        .mockResolvedValueOnce({ ...ROW, guildId: 'lon-ton' });

      await service.update(
        GUILD,
        ROW.id,
        { guildId: 'lon-ton' },
        { ...ADMIN, memberId: 'admin-row' },
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(audit.record).toHaveBeenCalledTimes(1);
      const [[entry]] = audit.record.mock.calls as [[AuditEntryInput]];
      expect(entry).toMatchObject({
        source: 'WEB',
        guildId: 'lon-ton',
        targetId: ROW.id,
        actor: {
          discordId: ADMIN.sub,
          role: GuildRole.ADMIN,
          memberId: 'admin-row',
        },
        payload: { fromGuildId: GUILD, toGuildId: 'lon-ton' },
        change: {
          before: { guildId: GUILD },
          after: { guildId: 'lon-ton' },
        },
      });
    });

    it('ADMIN sửa thường không ghi dòng nhật ký riêng', async () => {
      await service.update(GUILD, ROW.id, { name: 'Mèo Mới' }, ADMIN);

      expect(audit.record).not.toHaveBeenCalled();
    });

    it('ADMIN gửi đúng bang hiện tại thì không chuyển gì', async () => {
      await service.update(GUILD, ROW.id, { guildId: GUILD }, ADMIN);

      expect(prisma.character.update).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('ADMIN chuyển sang bang không tồn tại bị 400', async () => {
      await expect(
        service.update(GUILD, ROW.id, { guildId: 'bang-la' }, ADMIN),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('Quản lý đổi bang của thành viên bị 403', async () => {
      await expect(
        service.update(GUILD, ROW.id, { guildId: 'lon-ton' }, MANAGER),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });
  });

  describe('listRowsInGuild', () => {
    it('trả nguyên hàng Prisma của một bang, sắp theo tên, không qua codec nào', async () => {
      const rows = await service.listRowsInGuild(GUILD);

      expect(prisma.character.findMany).toHaveBeenCalledWith({
        where: { guildId: GUILD },
        orderBy: { name: 'asc' },
      });
      expect(rows).toEqual([ROW]);
    });

    it('hàng thô còn đủ trường để caller tự chọn codec của mình', async () => {
      prisma.character.findMany.mockResolvedValue([
        { ...ROW, discordId: '123456789012345678' },
      ]);

      const [row] = await service.listRowsInGuild(GUILD);

      expect(row.discordId).toBe('123456789012345678');
      expect(row).toHaveProperty('createdAt');
    });
  });

  describe('create', () => {
    it('sinh id mang prefix từ tên', async () => {
      await service.create(GUILD, {
        name: 'Mèo Béo',
        guildClass: GuildClass.CUU_LINH,
      });

      const { data } = prisma.character.create.mock.calls[0][0];
      expect(data.id).toMatch(/^meo-beo-[a-z0-9]{6}$/);
      expect(data.name).toBe('Mèo Béo');
      expect(data.guildClass).toBe(GuildClass.CUU_LINH);
    });

    it('gán luôn Discord ID khi được truyền vào', async () => {
      await service.create(GUILD, {
        name: 'Mèo Béo',
        guildClass: GuildClass.CUU_LINH,
        discordId: '123456789012345678',
      });

      const { data } = prisma.character.create.mock.calls[0][0];
      expect(data.discordId).toBe('123456789012345678');
    });

    it('để discordId null khi không truyền', async () => {
      await service.create(GUILD, {
        name: 'Mèo Béo',
        guildClass: GuildClass.CUU_LINH,
      });

      const { data } = prisma.character.create.mock.calls[0][0];
      expect(data.discordId).toBeNull();
    });

    it('báo 409 và không thử lại khi Discord ID đã có người dùng', async () => {
      prisma.character.create.mockRejectedValue(DISCORD_ID_VIOLATION);

      await expect(
        service.create(GUILD, {
          name: 'Mèo Béo',
          guildClass: GuildClass.CUU_LINH,
          discordId: '123456789012345678',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.character.create).toHaveBeenCalledTimes(1);
    });

    it('vẫn báo 409 khi Prisma đổi hình dạng lỗi và ta không nhận ra', async () => {
      // Guards against what actually happened: `meta` changed shape, isDiscordIdViolation returned
      // false, create assumed a primary key collision and retried - the second attempt broke the
      // same way and escaped as a 500. insert() generates a new id every time and Character has
      // only two unique constraints, so a second P2002 is certainly discordId whether `meta` can be
      // read or not.
      const UNRECOGNISED = Object.assign(
        new Error('Unique constraint failed'),
        {
          code: 'P2002',
          meta: { somethingPrismaChangedLater: true },
        },
      );
      prisma.character.create
        .mockRejectedValueOnce(UNRECOGNISED)
        .mockRejectedValueOnce(UNRECOGNISED);

      await expect(
        service.create(GUILD, {
          name: 'Mèo Béo',
          guildClass: GuildClass.CUU_LINH,
          discordId: '123456789012345678',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.character.create).toHaveBeenCalledTimes(2);
    });

    it('lỗi không phải trùng khoá ở lần thử lại thì ném nguyên vẹn', async () => {
      const BOOM = new Error('database sập');
      prisma.character.create
        .mockRejectedValueOnce(UNIQUE_VIOLATION)
        .mockRejectedValueOnce(BOOM);

      await expect(
        service.create(GUILD, {
          name: 'Mèo Béo',
          guildClass: GuildClass.CUU_LINH,
        }),
      ).rejects.toThrow('database sập');
    });

    it('sinh lại id và thử lần nữa khi đụng khoá chính', async () => {
      prisma.character.create
        .mockRejectedValueOnce(UNIQUE_VIOLATION)
        .mockResolvedValueOnce(ROW);

      const member = await service.create(GUILD, {
        name: 'Mèo Béo',
        guildClass: GuildClass.CUU_LINH,
      });

      expect(prisma.character.create).toHaveBeenCalledTimes(2);
      const firstId = prisma.character.create.mock.calls[0][0].data.id;
      const secondId = prisma.character.create.mock.calls[1][0].data.id;
      expect(firstId).not.toBe(secondId);
      expect(member.id).toBe(ROW.id);
    });

    it('không nuốt lỗi Prisma khác', async () => {
      prisma.character.create.mockRejectedValue(OTHER_ERROR);

      await expect(
        service.create(GUILD, {
          name: 'Mèo Béo',
          guildClass: GuildClass.CUU_LINH,
        }),
      ).rejects.toThrow('Connection lost');
      expect(prisma.character.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('update', () => {
    it('chỉ gửi xuống Prisma những field được truyền vào', async () => {
      await service.update(GUILD, ROW.id, { name: 'Mèo Mập' }, ADMIN);

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: GUILD, role: GuildRole.MEMBER },
        data: { name: 'Mèo Mập' },
      });
    });

    it('ném NotFoundException khi không có thành viên đó', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      await expect(
        service.update(GUILD, 'khong-co', { name: 'X' }, ADMIN),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });
  });

  describe('vai Quản lý và Grant', () => {
    /** The member row an update lands on, in the given role. */
    function rowWith(role: GuildRole): void {
      prisma.character.findUnique.mockResolvedValue({ ...ROW, role });
    }

    it('Admin đặt thành viên làm Quản lý cùng Grant', async () => {
      await service.update(
        GUILD,
        ROW.id,
        {
          role: GuildRole.MANAGER,
          capabilities: [Capability.TEAM_BUILDER, Capability.TACTICS],
          grantedCommands: [GrantableCommand.THONG_BAO],
        },
        ADMIN,
      );

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: GUILD, role: GuildRole.MEMBER },
        data: {
          role: GuildRole.MANAGER,
          capabilities: [Capability.TEAM_BUILDER, Capability.TACTICS],
          grantedCommands: [GrantableCommand.THONG_BAO],
        },
      });
    });

    it('lên Quản lý mà không tick gì thì không có Grant nào', async () => {
      await service.update(GUILD, ROW.id, { role: GuildRole.MANAGER }, ADMIN);

      const { data } = prisma.character.update.mock.calls[0][0];

      expect(data.capabilities ?? []).toEqual([]);
      expect(data.grantedCommands ?? []).toEqual([]);
    });

    it('đổi Grant của Quản lý đang có mà không gửi lại vai', async () => {
      rowWith(GuildRole.MANAGER);

      await service.update(
        GUILD,
        ROW.id,
        { capabilities: [Capability.CAT_RACE] },
        ADMIN,
      );

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: GUILD, role: GuildRole.MANAGER },
        data: { capabilities: [Capability.CAT_RACE] },
      });
    });

    it('bỏ trùng Grant gửi lên', async () => {
      rowWith(GuildRole.MANAGER);

      await service.update(
        GUILD,
        ROW.id,
        { capabilities: [Capability.CAT_RACE, Capability.CAT_RACE] },
        ADMIN,
      );

      expect(
        prisma.character.update.mock.calls[0][0].data.capabilities,
      ).toEqual([Capability.CAT_RACE]);
    });

    it.each([GuildRole.MEMBER, GuildRole.ADMIN])(
      'hạ Quản lý xuống %s thì xóa sạch Grant',
      async (role) => {
        rowWith(GuildRole.MANAGER);
        prisma.character.count.mockResolvedValue(1);

        await service.update(GUILD, ROW.id, { role }, ADMIN);

        expect(prisma.character.update).toHaveBeenCalledWith({
          where: { id: ROW.id, guildId: GUILD, role: GuildRole.MANAGER },
          data: { role, capabilities: [], grantedCommands: [] },
        });
      },
    );

    it('lên lại Quản lý thì cấp lại từ đầu, không giữ Grant cũ', async () => {
      rowWith(GuildRole.MEMBER);

      await service.update(GUILD, ROW.id, { role: GuildRole.MANAGER }, ADMIN);

      const { data } = prisma.character.update.mock.calls[0][0];

      expect(data.capabilities ?? []).toEqual([]);
      expect(data.grantedCommands ?? []).toEqual([]);
    });

    it.each([GuildRole.MEMBER, GuildRole.ADMIN])(
      'từ chối Grant gửi kèm vai %s: chỉ Quản lý mới có Grant',
      async (role) => {
        await expect(
          service.update(
            GUILD,
            ROW.id,
            { role, capabilities: [Capability.TACTICS] },
            ADMIN,
          ),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.character.update).not.toHaveBeenCalled();
      },
    );

    it('từ chối Grant cho một Member không đổi vai', async () => {
      await expect(
        service.update(
          GUILD,
          ROW.id,
          { grantedCommands: [GrantableCommand.CHAO_MUNG] },
          ADMIN,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('hạ Admin cuối cùng xuống Quản lý bị chặn', async () => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        role: GuildRole.ADMIN,
      });
      prisma.character.count.mockResolvedValue(0);

      await expect(
        service.update(GUILD, ROW.id, { role: GuildRole.MANAGER }, ADMIN),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('hạ Admin xuống Quản lý được khi còn Admin khác', async () => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        role: GuildRole.ADMIN,
      });
      prisma.character.count.mockResolvedValue(1);

      await service.update(GUILD, ROW.id, { role: GuildRole.MANAGER }, ADMIN);

      expect(prisma.character.update).toHaveBeenCalled();
    });

    it.each([
      ['vai', { role: GuildRole.MANAGER }],
      ['Capability', { capabilities: [Capability.MEMBERS] }],
      ['command', { grantedCommands: [GrantableCommand.THONG_BAO] }],
    ])('người không phải Admin gửi %s bị từ chối', async (_field, input) => {
      for (const caller of [MANAGER, callerOf(GuildRole.MEMBER)]) {
        await expect(
          service.update(GUILD, ROW.id, input, caller),
        ).rejects.toThrow(ForbiddenException);
      }
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('người không phải Admin tự nâng mình bằng cách gửi lại đúng vai hiện có cũng bị từ chối', async () => {
      rowWith(GuildRole.MANAGER);

      await expect(
        service.update(GUILD, ROW.id, { role: GuildRole.MANAGER }, MANAGER),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Quản lý có Capability thành viên', () => {
    /** Point the update at a row of the given role. */
    function targetIs(role: GuildRole): void {
      prisma.character.findUnique.mockResolvedValue({ ...ROW, role });
    }

    it('sửa được tên, lưu phái và Discord ID của một Member', async () => {
      targetIs(GuildRole.MEMBER);

      await service.update(
        GUILD,
        ROW.id,
        {
          name: 'Mèo Mập',
          guildClass: GuildClass.THIET_Y,
          discordId: '123456789012345678',
        },
        MANAGER,
      );

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: GUILD, role: GuildRole.MEMBER },
        data: {
          name: 'Mèo Mập',
          guildClass: GuildClass.THIET_Y,
          discordId: '123456789012345678',
        },
      });
    });

    it.each([GuildRole.MANAGER, GuildRole.ADMIN])(
      'bị từ chối khi ghi lên hàng %s, kể cả chỉ đổi tên',
      async (role) => {
        targetIs(role);

        await expect(
          service.update(GUILD, ROW.id, { name: 'Mèo Mập' }, MANAGER),
        ).rejects.toThrow(ForbiddenException);
        expect(prisma.character.update).not.toHaveBeenCalled();
      },
    );

    it('không tự sửa hàng của chính mình khi mình là Quản lý', async () => {
      targetIs(GuildRole.MANAGER);

      await expect(
        service.update(GUILD, ROW.id, { discordId: null }, MANAGER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('không đổi vai hay Grant của Member dù chỉ gửi kèm tên', async () => {
      targetIs(GuildRole.MEMBER);

      await expect(
        service.update(
          GUILD,
          ROW.id,
          { name: 'X', role: GuildRole.ADMIN },
          MANAGER,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('Admin vẫn sửa được hàng của Quản lý và Admin khác', async () => {
      for (const role of [GuildRole.MANAGER, GuildRole.ADMIN]) {
        targetIs(role);

        await service.update(GUILD, ROW.id, { name: 'Mèo Mập' }, ADMIN);
      }

      expect(prisma.character.update).toHaveBeenCalledTimes(2);
    });

    it('thêm thành viên mới luôn là Member, không mang Grant', async () => {
      await service.create(GUILD, {
        name: 'Mèo Mới',
        guildClass: GuildClass.THIET_Y,
        // A body can name a role; the create path has no way to carry it into the row.
        ...({ role: GuildRole.ADMIN } as object),
      });

      const { data } = prisma.character.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };

      expect(data).not.toHaveProperty('role');
      expect(data).not.toHaveProperty('capabilities');
      expect(data).not.toHaveProperty('grantedCommands');
    });
  });

  describe('Đương Gia', () => {
    const LEADER = callerOf(GuildRole.GUILD_LEADER);

    /** Point the write at a row of the given role. */
    function targetIs(role: GuildRole): void {
      prisma.character.findUnique.mockResolvedValue({ ...ROW, role });
    }

    it('phong Quản lý kèm Grants cho bang chúng', async () => {
      targetIs(GuildRole.MEMBER);

      await service.update(
        GUILD,
        ROW.id,
        { role: GuildRole.MANAGER, capabilities: [Capability.POV] },
        LEADER,
      );

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: GUILD, role: GuildRole.MEMBER },
        data: { role: GuildRole.MANAGER, capabilities: [Capability.POV] },
      });
    });

    it('đổi Grants của Quản lý mà không gửi vai', async () => {
      targetIs(GuildRole.MANAGER);

      await service.update(
        GUILD,
        ROW.id,
        { grantedCommands: [GrantableCommand.THONG_BAO] },
        LEADER,
      );

      expect(prisma.character.update).toHaveBeenCalled();
    });

    it.each([GuildRole.ADMIN, GuildRole.GUILD_LEADER])(
      'không phong %s',
      async (role) => {
        targetIs(GuildRole.MEMBER);

        await expect(
          service.update(GUILD, ROW.id, { role }, LEADER),
        ).rejects.toThrow(
          'Chỉ ADMIN được phong hoặc bãi nhiệm Đương Gia và ADMIN.',
        );
        expect(prisma.character.update).not.toHaveBeenCalled();
      },
    );

    it.each([GuildRole.ADMIN, GuildRole.GUILD_LEADER])(
      'không sửa hay xoá hàng %s',
      async (role) => {
        targetIs(role);

        await expect(
          service.update(GUILD, ROW.id, { name: 'X' }, LEADER),
        ).rejects.toThrow(ForbiddenException);
        await expect(service.remove(GUILD, ROW.id, LEADER)).rejects.toThrow(
          ForbiddenException,
        );
        expect(prisma.character.update).not.toHaveBeenCalled();
        expect(prisma.character.delete).not.toHaveBeenCalled();
      },
    );

    it('xoá được bang chúng và Quản lý của bang mình', async () => {
      for (const role of [GuildRole.MEMBER, GuildRole.MANAGER]) {
        targetIs(role);
        await service.remove(GUILD, ROW.id, LEADER);
      }

      expect(prisma.character.delete).toHaveBeenCalledTimes(2);
    });

    it('không đổi bang của thành viên', async () => {
      await expect(
        service.update(GUILD, ROW.id, { guildId: 'lon-ton' }, LEADER),
      ).rejects.toThrow('Chỉ ADMIN được đổi bang của thành viên.');
    });
  });

  describe('tối đa năm Đương Gia mỗi bang', () => {
    it('ADMIN phong Đương Gia khi bang còn chỗ, khoá theo bang rồi mới đếm', async () => {
      prisma.character.count.mockResolvedValue(4);

      await service.update(
        GUILD,
        ROW.id,
        { role: GuildRole.GUILD_LEADER },
        ADMIN,
      );

      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.character.count.mock.invocationCallOrder.at(-1) ?? 0,
      );
      expect(prisma.character.count).toHaveBeenLastCalledWith({
        where: { guildId: GUILD, role: GuildRole.GUILD_LEADER },
      });
      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id, guildId: GUILD, role: GuildRole.MEMBER },
        data: {
          role: GuildRole.GUILD_LEADER,
          capabilities: [],
          grantedCommands: [],
        },
      });
    });

    it('bang đủ năm thì từ chối bằng câu tiếng Việt', async () => {
      prisma.character.count.mockResolvedValue(5);

      await expect(
        service.update(GUILD, ROW.id, { role: GuildRole.GUILD_LEADER }, ADMIN),
      ).rejects.toThrow(
        'Bang này đã đủ 5 Đương Gia. Hãy bãi nhiệm một người trước khi phong thêm.',
      );
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('gửi lại đúng vai Đương Gia không đếm, không khoá', async () => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        role: GuildRole.GUILD_LEADER,
      });
      prisma.character.count.mockResolvedValue(5);

      await service.update(
        GUILD,
        ROW.id,
        { role: GuildRole.GUILD_LEADER },
        ADMIN,
      );

      expect(prisma.$executeRaw).not.toHaveBeenCalled();
      expect(prisma.character.update).toHaveBeenCalled();
    });
  });

  describe('ghi có điều kiện theo vai đã kiểm tra', () => {
    it('chỉ ghi khi hàng còn đúng vai đã được đọc và kiểm tra', async () => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        role: GuildRole.MEMBER,
      });

      await service.update(GUILD, ROW.id, { name: 'Mèo Mập' }, MANAGER);

      expect(prisma.character.update.mock.calls[0][0].where).toEqual({
        id: ROW.id,
        guildId: GUILD,
        role: GuildRole.MEMBER,
      });
    });

    it('báo 409 khi vai đổi giữa lúc kiểm tra và lúc ghi, thay vì ghi lên hàng mới', async () => {
      // A Manager was checked against a Member row; an Admin promoted that row before the write.
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        role: GuildRole.MEMBER,
      });
      prisma.character.update.mockRejectedValue(
        Object.assign(new Error('Record to update not found'), {
          code: 'P2025',
        }),
      );

      await expect(
        service.update(GUILD, ROW.id, { name: 'Mèo Mập' }, MANAGER),
      ).rejects.toThrow(ConflictException);
    });

    it('cũng báo 409 trên đường đổi vai trong transaction', async () => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        role: GuildRole.MANAGER,
      });
      prisma.character.update.mockRejectedValue(
        Object.assign(new Error('Record to update not found'), {
          code: 'P2025',
        }),
      );

      await expect(
        service.update(GUILD, ROW.id, { role: GuildRole.MEMBER }, ADMIN),
      ).rejects.toThrow(ConflictException);
    });

    it('lỗi Prisma khác vẫn nổi lên nguyên trạng', async () => {
      prisma.character.update.mockRejectedValue(OTHER_ERROR);

      await expect(
        service.update(GUILD, ROW.id, { name: 'X' }, ADMIN),
      ).rejects.toBe(OTHER_ERROR);
    });
  });

  describe('gán Discord ID', () => {
    it('trả 409 khi Discord ID đã thuộc thành viên khác', async () => {
      prisma.character.update.mockRejectedValue(UNIQUE_VIOLATION);

      await expect(
        service.update(
          GUILD,
          ROW.id,
          { discordId: '123456789012345678' },
          ADMIN,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('không nuốt lỗi Prisma khác khi sửa', async () => {
      prisma.character.update.mockRejectedValue(OTHER_ERROR);

      await expect(
        service.update(GUILD, ROW.id, { name: 'X' }, ADMIN),
      ).rejects.toThrow('Connection lost');
    });

    it('tra được thành viên theo Discord ID, trả nguyên hàng', async () => {
      const linked = {
        ...ROW,
        discordId: '123456789012345678',
        discordUsername: 'meobeo',
        role: GuildRole.ADMIN,
      };
      prisma.character.findUnique.mockResolvedValue(linked);

      await expect(
        service.findByDiscordId('123456789012345678'),
      ).resolves.toEqual(linked);
      // No `select`: every caller of this needed more than the id and the role, and was reading the
      // same row a second time to get it.
      expect(prisma.character.findUnique).toHaveBeenCalledWith({
        where: { discordId: '123456789012345678' },
      });
    });

    it('trả null khi chưa ai được gán Discord ID đó', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      await expect(service.findByDiscordId('111')).resolves.toBeNull();
    });

    it('tra nhiều Discord ID trong một lần đọc', async () => {
      const linked = { ...ROW, discordId: '111' };
      prisma.character.findMany.mockResolvedValue([linked]);

      await expect(service.findByDiscordIds(['111', '222'])).resolves.toEqual([
        linked,
      ]);
      expect(prisma.character.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.character.findMany).toHaveBeenCalledWith({
        where: { discordId: { in: ['111', '222'] } },
      });
    });

    it('ghi lại tên Discord, avatar và thời điểm đăng nhập gần nhất', async () => {
      const at = new Date('2026-08-24T10:00:00.000Z');

      await service.touchLogin(ROW.id, 'meobeo', 'a1b2c3d4e5f6', at, null);

      // Neither the name nor the class is in `data`: the name is never synced, and a null class keeps
      // the stored one.
      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id },
        data: {
          discordUsername: 'meobeo',
          discordAvatar: 'a1b2c3d4e5f6',
          lastLoginAt: at,
        },
      });
    });

    it('ghi đè lưu phái khi Discord có đúng một role phái', async () => {
      await service.touchLogin(
        ROW.id,
        'meobeo',
        null,
        NOW,
        GuildClass.HUYEN_CO,
      );

      expect(prisma.character.update.mock.calls[0][0].data).toMatchObject({
        guildClass: GuildClass.HUYEN_CO,
      });
    });

    it('ghi null khi tài khoản Discord để ảnh mặc định', async () => {
      const at = new Date('2026-08-24T10:00:00.000Z');

      await service.touchLogin(ROW.id, 'meobeo', null, at, null);

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id },
        data: {
          discordUsername: 'meobeo',
          discordAvatar: null,
          lastLoginAt: at,
        },
      });
    });
  });

  describe('moveToGuild', () => {
    const FUTURE = new Date('2026-08-25T12:00:00.000Z');
    const PAST = new Date('2026-08-20T12:00:00.000Z');

    beforeEach(() => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        guildId: GUILD,
        role: GuildRole.MEMBER,
      });
    });

    it('chuyển bang lúc đăng nhập ghi nhật ký nguồn SIGN_IN, người làm là chính thành viên, kèm trước và sau', async () => {
      prisma.character.update.mockResolvedValue({ ...ROW, guildId: 'lon-ton' });

      await service.moveToGuild(ROW.id, 'lon-ton', 'SIGN_IN');

      const [entry] = audit.record.mock.calls[0] as [unknown];
      expect(entry).toMatchObject({
        source: 'SIGN_IN',
        guildId: 'lon-ton',
        targetId: ROW.id,
        actor: { memberId: ROW.id, name: ROW.name },
        change: {
          before: { guildId: GUILD },
          after: { guildId: 'lon-ton' },
        },
      });
    });

    it('chuyển bang lúc đăng nhập ghi thêm dòng ở bang nguồn: cùng giờ, cùng trước và sau, ghi rõ nguồn và đích', async () => {
      prisma.character.update.mockResolvedValue({ ...ROW, guildId: 'lon-ton' });

      await service.moveToGuild(ROW.id, 'lon-ton', 'SIGN_IN');

      expect(audit.record).toHaveBeenCalledTimes(2);
      const calls = audit.record.mock.calls as [AuditEntryInput][];
      const [toEntry, fromEntry] = calls.map(([entry]) => entry);
      expect(toEntry.guildId).toBe('lon-ton');
      expect(fromEntry.guildId).toBe(GUILD);
      expect(fromEntry).toEqual({ ...toEntry, guildId: GUILD });
      expect(toEntry.at).toEqual(NOW);
      expect(toEntry.payload).toEqual({
        fromGuildId: GUILD,
        toGuildId: 'lon-ton',
      });
    });

    it('ADMIN đổi bang không ghi dòng riêng: dòng của request đã mang trước và sau', async () => {
      await service.moveToGuild(ROW.id, 'lon-ton', 'ADMIN');

      expect(audit.record).not.toHaveBeenCalled();
    });

    it('đã ở bang đích thì không ghi gì', async () => {
      await service.moveToGuild(ROW.id, GUILD, 'SIGN_IN');

      expect(audit.record).not.toHaveBeenCalled();
    });

    it('đổi bang cho thành viên', async () => {
      await service.moveToGuild(ROW.id, 'lon-ton', 'SIGN_IN');

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id },
        data: {
          guildId: 'lon-ton',
          role: GuildRole.MEMBER,
          capabilities: [],
          grantedCommands: [],
        },
      });
    });

    it('Quản lý thành bang chúng và mất Grants', async () => {
      prisma.character.findUnique.mockResolvedValue({
        ...ROW,
        guildId: GUILD,
        role: GuildRole.MANAGER,
      });

      await service.moveToGuild(ROW.id, 'lon-ton', 'SIGN_IN');

      expect(prisma.character.update.mock.calls[0][0].data).toEqual({
        guildId: 'lon-ton',
        role: GuildRole.MEMBER,
        capabilities: [],
        grantedCommands: [],
      });
    });

    it('đã ở bang đích thì không làm gì', async () => {
      await service.moveToGuild(ROW.id, GUILD, 'SIGN_IN');

      expect(prisma.character.update).not.toHaveBeenCalled();
      expect(prisma.battleSession.findMany).not.toHaveBeenCalled();
    });

    it('thành viên không tồn tại thì 404', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      await expect(
        service.moveToGuild('khong-co', 'lon-ton', 'ADMIN'),
      ).rejects.toThrow(NotFoundException);
    });

    it('gỡ ô đội hình chưa đánh của bang cũ, giữ ô có ghi chú, tăng version', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        { id: 'gw-giang-ho-2026-08-25', dateTime: FUTURE },
      ]);
      prisma.formationSlot.deleteMany.mockResolvedValue({ count: 1 });
      prisma.formationSlot.updateMany.mockResolvedValue({ count: 1 });

      await service.moveToGuild(ROW.id, 'lon-ton', 'SIGN_IN');

      const held = {
        characterId: ROW.id,
        match: { sessionId: 'gw-giang-ho-2026-08-25' },
      };
      expect(prisma.battleSession.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ guildId: GUILD }) as unknown,
        }),
      );
      expect(prisma.formationSlot.deleteMany).toHaveBeenCalledWith({
        where: { ...held, note: null },
      });
      expect(prisma.formationSlot.updateMany).toHaveBeenCalledWith({
        where: held,
        data: { characterId: null },
      });
      expect(prisma.battleSession.update).toHaveBeenCalledWith({
        where: { id: 'gw-giang-ho-2026-08-25' },
        data: { formationVersion: { increment: 1 } },
      });
    });

    it('để nguyên đội hình của trận đã đánh', async () => {
      prisma.battleSession.findMany.mockResolvedValue([
        { id: 'gw-giang-ho-2026-08-20', dateTime: PAST },
      ]);

      await service.moveToGuild(ROW.id, 'lon-ton', 'SIGN_IN');

      expect(prisma.formationSlot.deleteMany).not.toHaveBeenCalled();
      expect(prisma.battleSession.update).not.toHaveBeenCalled();
      expect(prisma.character.update).toHaveBeenCalled();
    });
  });

  describe('chuyển bang kèm đổi vai', () => {
    /** The one member row, which every write changes so the move reads what the edit left. */
    let row: typeof ROW;

    /**
     * Start the member in the source Guild with a role and its Grants.
     * @param role - Role stored before the save
     * @param grants - Capabilities stored before the save
     */
    function memberIs(role: GuildRole, grants: Capability[] = []): void {
      row = { ...ROW, role, capabilities: grants };
    }

    beforeEach(() => {
      memberIs(GuildRole.MEMBER);
      prisma.character.findUnique.mockImplementation(() =>
        Promise.resolve(row),
      );
      prisma.character.update.mockImplementation(({ data }) => {
        row = { ...row, ...data };

        return Promise.resolve(row);
      });
      prisma.character.count.mockResolvedValue(0);
    });

    /** Save the Admin's dialog with a move to Lon Ton. */
    function moveWith(input: {
      role?: GuildRole;
      capabilities?: Capability[];
      grantedCommands?: GrantableCommand[];
    }) {
      return service.update(
        GUILD,
        ROW.id,
        { guildId: 'lon-ton', ...input },
        ADMIN,
      );
    }

    it('bổ nhiệm Đương Gia cùng lúc chuyển bang thì giữ vai ở bang đích', async () => {
      const member = await moveWith({ role: GuildRole.GUILD_LEADER });

      expect(member).toMatchObject({
        guildId: 'lon-ton',
        role: GuildRole.GUILD_LEADER,
      });
    });

    it('đếm ghế Đương Gia ở bang đích: bang cũ đủ ghế không cản', async () => {
      prisma.character.count.mockImplementation(
        ({ where }: { where: { guildId?: string } }) =>
          Promise.resolve(where.guildId === GUILD ? 5 : 4),
      );

      await expect(
        moveWith({ role: GuildRole.GUILD_LEADER }),
      ).resolves.toMatchObject({ role: GuildRole.GUILD_LEADER });
      expect(prisma.character.count).toHaveBeenLastCalledWith({
        where: { guildId: 'lon-ton', role: GuildRole.GUILD_LEADER },
      });
    });

    it('bang đích đủ ghế Đương Gia thì từ chối, không ghi gì, kể cả bang', async () => {
      prisma.character.count.mockResolvedValue(5);

      await expect(moveWith({ role: GuildRole.GUILD_LEADER })).rejects.toThrow(
        'Bang này đã đủ 5 Đương Gia.',
      );
      expect(prisma.character.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('bổ nhiệm Quản lý cùng lúc chuyển bang thì giữ vai và quyền đã gửi', async () => {
      const member = await moveWith({
        role: GuildRole.MANAGER,
        capabilities: [Capability.TACTICS],
        grantedCommands: [GrantableCommand.THONG_BAO],
      });

      expect(member).toMatchObject({
        guildId: 'lon-ton',
        role: GuildRole.MANAGER,
        capabilities: [Capability.TACTICS],
        grantedCommands: [GrantableCommand.THONG_BAO],
      });
    });

    it('vai gửi lại y nguyên: Đương Gia về Member ở bang đích', async () => {
      memberIs(GuildRole.GUILD_LEADER);

      const member = await moveWith({ role: GuildRole.GUILD_LEADER });

      expect(member).toMatchObject({
        guildId: 'lon-ton',
        role: GuildRole.MEMBER,
      });
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('vai gửi lại y nguyên: Quản lý thành bang chúng, mất quyền', async () => {
      memberIs(GuildRole.MANAGER, [Capability.TACTICS]);

      const member = await moveWith({
        role: GuildRole.MANAGER,
        capabilities: [Capability.TACTICS],
      });

      expect(member).toMatchObject({
        guildId: 'lon-ton',
        role: GuildRole.MEMBER,
        capabilities: [],
      });
    });

    it('vai gửi lại y nguyên: Admin vẫn là Admin', async () => {
      memberIs(GuildRole.ADMIN);

      const member = await moveWith({ role: GuildRole.ADMIN });

      expect(member).toMatchObject({
        guildId: 'lon-ton',
        role: GuildRole.ADMIN,
      });
    });

    it('hạ Admin cuối cùng kèm chuyển bang vẫn bị từ chối', async () => {
      memberIs(GuildRole.ADMIN);

      await expect(moveWith({ role: GuildRole.MEMBER })).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('nhật ký hai bang ghi vai cuối cùng', async () => {
      const onChange = jest.fn();

      await service.update(
        GUILD,
        ROW.id,
        { guildId: 'lon-ton', role: GuildRole.GUILD_LEADER },
        ADMIN,
        onChange,
      );

      const change = {
        before: { guildId: GUILD, role: GuildRole.MEMBER },
        after: { guildId: 'lon-ton', role: GuildRole.GUILD_LEADER },
      };
      expect(onChange).toHaveBeenCalledWith({
        before: expect.objectContaining(change.before) as unknown,
        after: expect.objectContaining(change.after) as unknown,
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          guildId: 'lon-ton',
          change: {
            before: expect.objectContaining(change.before) as unknown,
            after: expect.objectContaining(change.after) as unknown,
          },
        }),
      );
    });
  });

  describe('register', () => {
    it('tạo thành viên ở bang đích kèm Discord ID rồi ghi hồ sơ Discord', async () => {
      await service.register({
        guildId: 'lon-ton',
        name: 'Mèo Béo',
        guildClass: GuildClass.CUU_LINH,
        discordId: '123456789012345678',
        discordUsername: 'meobeo',
        discordAvatar: null,
      });

      expect(prisma.character.create.mock.calls[0][0].data).toMatchObject({
        guildId: 'lon-ton',
        name: 'Mèo Béo',
        discordId: '123456789012345678',
      });
      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ROW.id },
        data: {
          discordUsername: 'meobeo',
          discordAvatar: null,
          lastLoginAt: NOW,
        },
      });
    });
  });

  describe('classSync', () => {
    it('báo đồng bộ khi đã cấu hình ít nhất một role phái', async () => {
      guilds.classOfRole.mockResolvedValue(
        new Map([['role-1', GuildClass.CUU_LINH]]),
      );

      await expect(service.classSync()).resolves.toEqual({ isSynced: true });
    });

    it('báo không đồng bộ khi chưa cấu hình role phái nào', async () => {
      await expect(service.classSync()).resolves.toEqual({ isSynced: false });
    });
  });

  describe('quản trị viên cuối cùng', () => {
    /** The row under the knife, when it is an admin. */
    const ADMIN_ROW = { ...ROW, role: GuildRole.ADMIN };

    /** Say how many *other* admins the guild still has. */
    function otherAdmins(count: number): void {
      prisma.character.findUnique.mockResolvedValue(ADMIN_ROW);
      prisma.character.count.mockResolvedValue(count);
    }

    it('không cho hạ quyền quản trị viên cuối cùng', async () => {
      otherAdmins(0);

      await expect(
        service.update(GUILD, ADMIN_ROW.id, { role: GuildRole.MEMBER }, ADMIN),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.character.update).not.toHaveBeenCalled();
    });

    it('không cho xoá quản trị viên cuối cùng, và không dọn ô đội hình nào', async () => {
      otherAdmins(0);

      await expect(service.remove(GUILD, ADMIN_ROW.id, ADMIN)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.character.delete).not.toHaveBeenCalled();
      // The transaction does roll back, but a refusal should never touch another module's table in
      // the first place - this is what keeps the guard-before-write order in `remove`.
      expect(prisma.formationSlot.deleteMany).not.toHaveBeenCalled();
    });

    it('hạ quyền được khi còn quản trị viên khác', async () => {
      otherAdmins(1);

      await service.update(
        GUILD,
        ADMIN_ROW.id,
        { role: GuildRole.MEMBER },
        ADMIN,
      );

      expect(prisma.character.update).toHaveBeenCalledWith({
        where: { id: ADMIN_ROW.id, guildId: GUILD, role: GuildRole.ADMIN },
        data: { role: GuildRole.MEMBER, capabilities: [], grantedCommands: [] },
      });
    });

    it('xoá được khi còn quản trị viên khác', async () => {
      otherAdmins(1);

      await service.remove(GUILD, ADMIN_ROW.id, ADMIN);

      expect(prisma.character.delete).toHaveBeenCalledWith({
        where: { id: ADMIN_ROW.id },
      });
    });

    it('không chặn khi người bị xoá không phải quản trị viên', async () => {
      // A guild whose only admins are DISCORD_ADMIN_IDS rescue IDs has zero admin rows. Deleting an
      // ordinary member there must still work — the guard is about losing an admin, not about the
      // count being zero.
      prisma.character.findUnique.mockResolvedValue(ROW);
      prisma.character.count.mockResolvedValue(0);

      await service.remove(GUILD, ROW.id, ADMIN);

      expect(prisma.character.delete).toHaveBeenCalled();
    });

    it('không chặn PATCH không đụng role, kể cả trên quản trị viên cuối cùng', async () => {
      otherAdmins(0);

      await service.update(GUILD, ADMIN_ROW.id, { name: 'Mèo Mập' }, ADMIN);

      expect(prisma.character.update).toHaveBeenCalled();
      // Renaming someone cannot cost a COUNT over the whole table.
      expect(prisma.character.count).not.toHaveBeenCalled();
    });

    it('không chặn khi role được gửi lên vẫn là ADMIN', async () => {
      otherAdmins(0);

      await service.update(
        GUILD,
        ADMIN_ROW.id,
        { role: GuildRole.ADMIN },
        ADMIN,
      );

      expect(prisma.character.update).toHaveBeenCalled();
      expect(prisma.character.count).not.toHaveBeenCalled();
    });

    it('đếm và ghi trong cùng một transaction', async () => {
      // Two admins each deleting the other: both counts read "2 admins" and both deletes run, and
      // the guild lands on zero. One transaction per write is what closes that window.
      otherAdmins(1);

      await service.remove(GUILD, ADMIN_ROW.id, ADMIN);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('remove', () => {
    it('xoá ô đội hình trống người và không ghi chú, cùng một transaction', async () => {
      await service.remove(GUILD, ROW.id, ADMIN);

      expect(prisma.formationSlot.deleteMany).toHaveBeenCalledWith({
        where: { characterId: ROW.id, note: null },
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('không đụng ô có ghi chú - khoá ngoại tự gỡ người, ghi chú ở lại', async () => {
      await service.remove(GUILD, ROW.id, ADMIN);

      const [args] = prisma.formationSlot.deleteMany.mock.calls[0] as [
        { where: { note: string | null } },
      ];
      expect(args.where.note).toBeNull();
    });

    it('xoá theo id', async () => {
      await service.remove(GUILD, ROW.id, ADMIN);

      expect(prisma.character.delete).toHaveBeenCalledWith({
        where: { id: ROW.id },
      });
    });

    it('ném NotFoundException khi không có thành viên đó', async () => {
      prisma.character.findUnique.mockResolvedValue(null);

      await expect(service.remove(GUILD, 'khong-co', ADMIN)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.character.delete).not.toHaveBeenCalled();
    });
  });
});
