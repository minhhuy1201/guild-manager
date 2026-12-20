import { BadRequestException, type Type } from '@nestjs/common';
import { GuildRole } from '@guild/shared/enums';
import { ZodValidationPipe } from 'nestjs-zod';

import { JwtAuthGuard, MemberGuard } from '../../../common';
import { guardsOf } from '../../../__tests__/guards-of';
import { PovDaysQueryDto } from '../dto/pov-days-query.dto';
import { PovMineQueryDto } from '../dto/pov-mine-query.dto';
import { PovController } from '../pov.controller';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

type QueryCase = [
  name: string,
  metatype: Type,
  defaults: Record<string, unknown>,
  badFilters: [name: string, query: Record<string, string>][],
];

const DAYS_DEFAULTS = {
  page: 1,
  pageSize: 10,
  q: '',
  kind: 'all',
  hasPov: false,
} as const;

describe('PovController', () => {
  const member = { memberId: 'm1', role: GuildRole.MEMBER, capabilities: [] };
  const povs = {
    recentMatches: jest.fn(),
    listDays: jest.fn(),
    listDay: jest.fn(),
    open: jest.fn(),
    listMine: jest.fn(),
    remove: jest.fn(),
    setHidden: jest.fn(),
  };
  const controller = new PovController(povs as never);

  afterEach(() => jest.resetAllMocks());

  it('needs a signed-in current member', () => {
    expect(guardsOf(PovController)).toEqual([JwtAuthGuard, MemberGuard]);
  });

  it('lists the recent matches unfiltered, for any current member', async () => {
    const choices = [
      { sessionId: 's1', matchIndex: 2, label: 'GW 13/12 · trận 2' },
    ];
    povs.recentMatches.mockResolvedValue(choices);

    await expect(controller.matches(GUILD)).resolves.toEqual(choices);
    expect(povs.recentMatches).toHaveBeenCalledWith(GUILD, '');
  });

  it('lists one page of days for the caller', async () => {
    const page = {
      items: [{ sessionId: 's1' }],
      total: 1,
      page: 2,
      pageSize: 20,
    };
    povs.listDays.mockResolvedValue(page);

    await expect(
      controller.days(GUILD, member, {
        ...DAYS_DEFAULTS,
        page: 2,
        pageSize: 20,
      }),
    ).resolves.toEqual(page);
    expect(povs.listDays).toHaveBeenCalledWith(GUILD, member, {
      ...DAYS_DEFAULTS,
      page: 2,
      pageSize: 20,
    });
  });

  it('lists one day for the caller', async () => {
    povs.listDay.mockResolvedValue({ matchCount: 2 });

    await expect(controller.day(GUILD, member, 's1')).resolves.toEqual({
      matchCount: 2,
    });
    expect(povs.listDay).toHaveBeenCalledWith(GUILD, member, 's1');
  });

  it('opens a POV for the caller', async () => {
    povs.open.mockResolvedValue({ status: 'HIDDEN' });

    await expect(controller.open(GUILD, member, 'p1')).resolves.toEqual({
      status: 'HIDDEN',
    });
    expect(povs.open).toHaveBeenCalledWith(GUILD, member, 'p1');
  });

  it("lists one page of the caller's own POVs", async () => {
    const page = { items: [{ id: 'p1' }], total: 1, page: 1, pageSize: 10 };
    povs.listMine.mockResolvedValue(page);

    await expect(
      controller.mine(GUILD, member, { page: 1, pageSize: 10, kind: 'all' }),
    ).resolves.toEqual(page);
    expect(povs.listMine).toHaveBeenCalledWith(GUILD, member, {
      page: 1,
      pageSize: 10,
      kind: 'all',
    });
  });

  describe.each<QueryCase>([
    [
      'the query of my POVs',
      PovMineQueryDto,
      { page: 1, pageSize: 10, kind: 'all' },
      [['an unknown kind', { kind: 'both' }]],
    ],
    [
      'the query of the battle days',
      PovDaysQueryDto,
      DAYS_DEFAULTS,
      [
        ['an unknown kind', { kind: 'both' }],
        ['a search past the length cap', { q: 'x'.repeat(101) }],
        ['a flag that is not a boolean', { hasPov: 'maybe' }],
      ],
    ],
  ])('%s', (_name, metatype, defaults, badFilters) => {
    const pipe = new ZodValidationPipe();

    /**
     * Run a raw query string through the global validation pipe, as a request would.
     * @param query - The parsed query string
     * @returns What the controller receives
     */
    function validate(query: Record<string, string>): unknown {
      return pipe.transform(query, { type: 'query', metatype });
    }

    it('fills the first page, the default size and no filter', () => {
      expect(validate({})).toEqual(defaults);
    });

    it.each([
      ['page 0', { page: '0' }],
      ['a size outside the offered set', { pageSize: '999' }],
      ...badFilters,
    ] as [string, Record<string, string>][])(
      'answers 400 for %s',
      (_name, query) => {
        expect(() => validate(query)).toThrow(BadRequestException);
      },
    );
  });

  it('reads the day filters from the query string', () => {
    const pipe = new ZodValidationPipe();

    expect(
      pipe.transform(
        { q: '  Rồng ', kind: 'gw', hasPov: 'true' },
        { type: 'query', metatype: PovDaysQueryDto },
      ),
    ).toEqual({ ...DAYS_DEFAULTS, q: 'Rồng', kind: 'gw', hasPov: true });
  });

  it("deletes the caller's POV", async () => {
    povs.remove.mockResolvedValue(undefined);

    await controller.remove(GUILD, member, 'p1');

    expect(povs.remove).toHaveBeenCalledWith(GUILD, member, 'p1');
  });

  it('hides or shows a POV from the body flag', async () => {
    povs.setHidden.mockResolvedValue({ id: 'p1', label: 'HIDDEN' });

    await expect(
      controller.setHidden(GUILD, member, 'p1', { hidden: true }),
    ).resolves.toEqual({ id: 'p1', label: 'HIDDEN' });
    expect(povs.setHidden).toHaveBeenCalledWith(GUILD, member, 'p1', true);
  });
});
