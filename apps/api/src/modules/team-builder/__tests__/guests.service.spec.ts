import { ConflictException, NotFoundException } from '@nestjs/common';
import { GuildClass } from '@guild/shared/enums';
import { GUESTS_PER_GUILD_MAX } from '@guild/shared/schemas';
import type { GuildId } from '@guild/shared/schemas';

import type {
  PrismaService,
  PrismaTransactionClient,
} from '../../../infrastructure/prisma/prisma.service';
import { GuestsService } from '../guests.service';

const GUILD = 'guild-a' as GuildId;

const ROW = { id: 'g1', name: 'Khách Một', guildClass: GuildClass.TO_VAN };

describe('GuestsService.list', () => {
  it('reads only the Guild, ordered by nameKey, and maps rows to Guests', async () => {
    const findMany = jest.fn().mockResolvedValue([ROW]);
    const service = new GuestsService({
      guest: { findMany },
    } as unknown as PrismaService);

    await expect(service.list(GUILD)).resolves.toEqual([ROW]);
    expect(findMany).toHaveBeenCalledWith({
      where: { guildId: GUILD },
      select: { id: true, name: true, guildClass: true },
      orderBy: { nameKey: 'asc' },
    });
  });

  it('drops columns outside the Guest shape', async () => {
    const service = new GuestsService({
      guest: {
        findMany: jest.fn().mockResolvedValue([{ ...ROW, guildId: 'secret' }]),
      },
    } as unknown as PrismaService);

    const [guest] = await service.list(GUILD);

    expect(guest).toEqual(ROW);
    expect(guest).not.toHaveProperty('guildId');
  });
});

describe('GuestsService.create', () => {
  let tx: {
    $executeRaw: jest.Mock;
    guest: { count: jest.Mock; create: jest.Mock };
  };
  let service: GuestsService;

  beforeEach(() => {
    tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      guest: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue(ROW),
      },
    };
    const prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    };
    service = new GuestsService(prisma as unknown as PrismaService);
  });

  it('locks the Guild, stores a lower-cased trimmed nameKey, and answers the Guest', async () => {
    const guest = await service.create(GUILD, {
      name: '  Khách Một',
      guildClass: GuildClass.TO_VAN,
    });

    expect(guest).toEqual(ROW);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.guest.create).toHaveBeenCalledWith({
      data: {
        guildId: GUILD,
        name: '  Khách Một',
        nameKey: 'khách một',
        guildClass: GuildClass.TO_VAN,
      },
      select: { id: true, name: true, guildClass: true },
    });
  });

  it('answers 409 and inserts nothing when the list is full', async () => {
    tx.guest.count.mockResolvedValue(GUESTS_PER_GUILD_MAX);

    await expect(
      service.create(GUILD, { name: 'Mới', guildClass: GuildClass.TO_VAN }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.guest.create).not.toHaveBeenCalled();
  });

  it('still adds one below the cap', async () => {
    tx.guest.count.mockResolvedValue(GUESTS_PER_GUILD_MAX - 1);

    await expect(
      service.create(GUILD, { name: 'Mới', guildClass: GuildClass.TO_VAN }),
    ).resolves.toEqual(ROW);
  });

  it('answers 409 when the name is taken', async () => {
    tx.guest.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.create(GUILD, { name: 'Mới', guildClass: GuildClass.TO_VAN }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rethrows any other failure untouched', async () => {
    const boom = new Error('db down');
    tx.guest.create.mockRejectedValue(boom);

    await expect(
      service.create(GUILD, { name: 'Mới', guildClass: GuildClass.TO_VAN }),
    ).rejects.toBe(boom);
  });
});

describe('GuestsService.update', () => {
  let findFirst: jest.Mock;
  let update: jest.Mock;
  let service: GuestsService;

  beforeEach(() => {
    findFirst = jest.fn().mockResolvedValue({ id: 'g1' });
    update = jest.fn().mockResolvedValue(ROW);
    service = new GuestsService({
      guest: { findFirst, update },
    } as unknown as PrismaService);
  });

  it('answers 404 when the Guild has no such Guest and writes nothing', async () => {
    findFirst.mockResolvedValue(null);

    await expect(
      service.update(GUILD, 'g1', { guildClass: GuildClass.TO_VAN }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'g1', guildId: GUILD },
      select: { id: true },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('writes name and nameKey together when renaming', async () => {
    await service.update(GUILD, 'g1', { name: 'Tên Mới' });

    expect(update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: { name: 'Tên Mới', nameKey: 'tên mới', guildClass: undefined },
      select: { id: true, name: true, guildClass: true },
    });
  });

  it('leaves name and nameKey out when only the class changes', async () => {
    await service.update(GUILD, 'g1', { guildClass: GuildClass.CUU_LINH });

    const [args] = update.mock.calls[0] as [{ data: object }];
    const { data } = args;
    expect(data).toEqual({ guildClass: GuildClass.CUU_LINH });
    expect(data).not.toHaveProperty('name');
    expect(data).not.toHaveProperty('nameKey');
  });

  it('answers 404 when the Guest is deleted between the lookup and the write', async () => {
    update.mockRejectedValue({ code: 'P2025' });

    await expect(
      service.update(GUILD, 'g1', { guildClass: GuildClass.TO_VAN }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('answers 409 when the new name is taken', async () => {
    update.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.update(GUILD, 'g1', { name: 'Trùng' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rethrows any other failure untouched', async () => {
    const boom = new Error('db down');
    update.mockRejectedValue(boom);

    await expect(service.update(GUILD, 'g1', { name: 'X' })).rejects.toBe(boom);
  });
});

describe('GuestsService.remove', () => {
  let tx: {
    formationSlot: { deleteMany: jest.Mock };
    guest: { deleteMany: jest.Mock };
  };
  let service: GuestsService;

  beforeEach(() => {
    tx = {
      formationSlot: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
      guest: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const prisma = {
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    };
    service = new GuestsService(prisma as unknown as PrismaService);
  });

  it('deletes the note-less slots scoped through the Guild, then the Guest', async () => {
    await expect(service.remove(GUILD, 'g1')).resolves.toBeUndefined();

    expect(tx.formationSlot.deleteMany).toHaveBeenCalledWith({
      where: { guestId: 'g1', note: null, guest: { guildId: GUILD } },
    });
    expect(tx.guest.deleteMany).toHaveBeenCalledWith({
      where: { id: 'g1', guildId: GUILD },
    });
  });

  it('answers 404 when no Guest of the Guild matched', async () => {
    tx.guest.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.remove(GUILD, 'g1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('GuestsService.listIds', () => {
  it('reads through the given client and answers a set of ids', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'g1' }, { id: 'g2' }]);
    const client = {
      guest: { findMany },
    } as unknown as PrismaTransactionClient;
    const service = new GuestsService({} as unknown as PrismaService);

    await expect(service.listIds(client, GUILD)).resolves.toEqual(
      new Set(['g1', 'g2']),
    );
    expect(findMany).toHaveBeenCalledWith({
      where: { guildId: GUILD },
      select: { id: true },
    });
  });
});
