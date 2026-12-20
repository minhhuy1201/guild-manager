import { NotFoundException } from '@nestjs/common';
import { GuildClass } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { GuestsService } from '../guests.service';

const GUILD = 'guild-a' as GuildId;

describe('GuestsService.update', () => {
  it('answers 404 when the Guest is deleted between the lookup and the write', async () => {
    const update = jest.fn().mockRejectedValue({ code: 'P2025' });
    const prisma = {
      guest: {
        findFirst: jest.fn().mockResolvedValue({ id: 'g1' }),
        update,
      },
    } as unknown as PrismaService;
    const service = new GuestsService(prisma);

    await expect(
      service.update(GUILD, 'g1', { guildClass: GuildClass.TO_VAN }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
