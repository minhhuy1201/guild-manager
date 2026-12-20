import { GuildRole } from '@guild/shared/enums';

import { roleAfterMove } from '../role-after-move';

describe('roleAfterMove', () => {
  it.each([GuildRole.ADMIN, GuildRole.MANAGER, GuildRole.MEMBER])(
    'giữ vai %s và xoá Grants',
    (role) => {
      expect(roleAfterMove(role)).toEqual({
        role,
        capabilities: [],
        grantedCommands: [],
      });
    },
  );

  it('Đương Gia thành bang chúng ở bang mới', () => {
    expect(roleAfterMove(GuildRole.GUILD_LEADER)).toEqual({
      role: GuildRole.MEMBER,
      capabilities: [],
      grantedCommands: [],
    });
  });
});
