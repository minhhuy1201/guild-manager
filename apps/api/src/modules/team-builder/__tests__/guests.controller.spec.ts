import { Capability, GuildClass } from '@guild/shared/enums';
import type { GuildId } from '@guild/shared/schemas';

import { CapabilityGuard, JwtAuthGuard } from '../../../common';
import { accessOf, guardsOf } from '../../../__tests__/guards-of';
import { GuestsController } from '../guests.controller';
import type { GuestsService } from '../guests.service';

const GUILD = 'giang-ho' as GuildId;

const GUEST = { id: 'g1', name: 'Khách Một', guildClass: GuildClass.TO_VAN };

describe('GuestsController', () => {
  let guests: {
    list: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };
  let controller: GuestsController;

  beforeEach(() => {
    guests = {
      list: jest.fn().mockResolvedValue([GUEST]),
      create: jest.fn().mockResolvedValue(GUEST),
      update: jest.fn().mockResolvedValue(GUEST),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    controller = new GuestsController(guests as unknown as GuestsService);
  });

  it('locks every endpoint behind the team builder Capability', () => {
    expect(guardsOf(GuestsController)).toEqual([JwtAuthGuard, CapabilityGuard]);
    expect(accessOf(GuestsController)).toEqual({
      kind: 'capability',
      capability: Capability.TEAM_BUILDER,
    });
  });

  it('lists the active Guild Guests', async () => {
    await expect(controller.list(GUILD)).resolves.toEqual([GUEST]);
    expect(guests.list).toHaveBeenCalledWith(GUILD);
  });

  it('creates a Guest in the active Guild', async () => {
    const body = { name: 'Khách Một', guildClass: GuildClass.TO_VAN };

    await expect(controller.create(GUILD, body)).resolves.toEqual(GUEST);
    expect(guests.create).toHaveBeenCalledWith(GUILD, body);
  });

  it('updates the Guest named by the path', async () => {
    const body = { name: 'Tên Mới' };

    await expect(controller.update(GUILD, 'g1', body)).resolves.toEqual(GUEST);
    expect(guests.update).toHaveBeenCalledWith(GUILD, 'g1', body);
  });

  it('deletes the Guest named by the path', async () => {
    await expect(controller.remove(GUILD, 'g1')).resolves.toBeUndefined();
    expect(guests.remove).toHaveBeenCalledWith(GUILD, 'g1');
  });
});
