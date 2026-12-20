import { FixedClock } from '../../../common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BattleSessionsService } from '../../battle-sessions/battle-sessions.public';
import { CharactersService } from '../../characters/characters.public';
import { TeamBuilderService } from '../team-builder.service';
import { guestsStub } from './guests-stub';

const GUILD = 'lon-ton';

describe('TeamBuilderService.teamOf', () => {
  let prisma: {
    formationSlot: { findFirst: jest.Mock };
    teamName: { findUnique: jest.Mock };
  };
  let service: TeamBuilderService;

  beforeEach(() => {
    prisma = {
      formationSlot: { findFirst: jest.fn().mockResolvedValue(null) },
      teamName: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    service = new TeamBuilderService(
      prisma as unknown as PrismaService,
      {} as BattleSessionsService,
      {} as CharactersService,
      guestsStub(),
      new FixedClock(new Date('2026-12-15T12:00:00+07:00')),
    );
  });

  it('tìm ô của thành viên trong đúng trận của ngày đánh', async () => {
    await service.teamOf(GUILD, 's1', 2, 'meo');

    expect(prisma.formationSlot.findFirst).toHaveBeenCalledWith({
      where: { characterId: 'meo', match: { sessionId: 's1', matchIndex: 2 } },
      select: { slotId: true },
    });
  });

  it('trả số team và tên team đã đặt', async () => {
    prisma.formationSlot.findFirst.mockResolvedValue({
      slotId: 'team-3-pos-2',
    });
    prisma.teamName.findUnique.mockResolvedValue({ team: 3, name: 'Hổ' });

    await expect(service.teamOf(GUILD, 's1', 1, 'meo')).resolves.toEqual({
      teamNumber: 3,
      teamName: 'Hổ',
    });
    expect(prisma.teamName.findUnique).toHaveBeenCalledWith({
      where: { guildId_team: { guildId: GUILD, team: 3 } },
    });
  });

  it('team chưa đặt tên thì dùng tên mặc định', async () => {
    prisma.formationSlot.findFirst.mockResolvedValue({
      slotId: 'team-7-pos-1',
    });

    await expect(service.teamOf(GUILD, 's1', 1, 'meo')).resolves.toEqual({
      teamNumber: 7,
      teamName: 'Đội 7',
    });
  });

  it('không có ô trong trận đó thì trả null', async () => {
    await expect(service.teamOf(GUILD, 's1', 1, 'meo')).resolves.toBeNull();
    expect(prisma.teamName.findUnique).not.toHaveBeenCalled();
  });

  it('slot id ngoài lưới thì báo lỗi, không lặng lẽ coi là ngoài đội hình', async () => {
    prisma.formationSlot.findFirst.mockResolvedValue({
      slotId: 'team-11-pos-1',
    });

    await expect(service.teamOf(GUILD, 's1', 1, 'meo')).rejects.toThrow(
      'team-11-pos-1',
    );
  });
});
