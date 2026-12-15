import { GuildRole } from '@guild/shared/enums';

import { JwtAuthGuard, MemberGuard } from '../../../common';
import { guardsOf } from '../../../__tests__/guards-of';
import { PovController } from '../pov.controller';

describe('PovController', () => {
  const member = { memberId: 'm1', role: GuildRole.MEMBER };
  const povs = {
    listDays: jest.fn(),
    listDay: jest.fn(),
    open: jest.fn(),
    insight: jest.fn(),
    listMine: jest.fn(),
    remove: jest.fn(),
    setHidden: jest.fn(),
  };
  const controller = new PovController(povs as never);

  afterEach(() => jest.resetAllMocks());

  it('needs a signed-in current member', () => {
    expect(guardsOf(PovController)).toEqual([JwtAuthGuard, MemberGuard]);
  });

  it('lists the days for the caller', async () => {
    povs.listDays.mockResolvedValue([{ sessionId: 's1' }]);

    await expect(controller.days(member)).resolves.toEqual([
      { sessionId: 's1' },
    ]);
    expect(povs.listDays).toHaveBeenCalledWith(member);
  });

  it('lists one day for the caller', async () => {
    povs.listDay.mockResolvedValue({ matchCount: 2 });

    await expect(controller.day(member, 's1')).resolves.toEqual({
      matchCount: 2,
    });
    expect(povs.listDay).toHaveBeenCalledWith(member, 's1');
  });

  it('opens a POV for the caller', async () => {
    povs.open.mockResolvedValue({ status: 'HIDDEN' });

    await expect(controller.open(member, 'p1')).resolves.toEqual({
      status: 'HIDDEN',
    });
    expect(povs.open).toHaveBeenCalledWith(member, 'p1');
  });

  it("lists the caller's own POVs", async () => {
    povs.listMine.mockResolvedValue([{ id: 'p1' }]);

    await expect(controller.mine(member)).resolves.toEqual([{ id: 'p1' }]);
    expect(povs.listMine).toHaveBeenCalledWith(member);
  });

  it("deletes the caller's POV", async () => {
    povs.remove.mockResolvedValue(undefined);

    await controller.remove(member, 'p1');

    expect(povs.remove).toHaveBeenCalledWith(member, 'p1');
  });

  it('hides or shows a POV from the body flag', async () => {
    povs.setHidden.mockResolvedValue({ id: 'p1', label: 'HIDDEN' });

    await expect(
      controller.setHidden(member, 'p1', { hidden: true }),
    ).resolves.toEqual({ id: 'p1', label: 'HIDDEN' });
    expect(povs.setHidden).toHaveBeenCalledWith(member, 'p1', true);
  });

  it('returns the Insight of a POV for the caller', async () => {
    povs.insight.mockResolvedValue({ povId: 'p1', lines: [] });

    await expect(controller.insight(member, 'p1')).resolves.toEqual({
      povId: 'p1',
      lines: [],
    });
    expect(povs.insight).toHaveBeenCalledWith(member, 'p1');
  });
});
