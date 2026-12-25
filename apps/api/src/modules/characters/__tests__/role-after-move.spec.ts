import { GuildRole } from '@guild/shared/enums';

import { roleAfterMove } from '../role-after-move';

describe('roleAfterMove', () => {
  it.each([GuildRole.ADMIN, GuildRole.MEMBER])(
    'giữ vai %s và xoá Grants',
    (role) => {
      expect(roleAfterMove(role)).toEqual({
        role,
        capabilities: [],
        grantedCommands: [],
      });
    },
  );

  it.each([GuildRole.MANAGER, GuildRole.GUILD_LEADER])(
    'vai %s thành bang chúng ở bang mới',
    (role) => {
      expect(roleAfterMove(role)).toEqual({
        role: GuildRole.MEMBER,
        capabilities: [],
        grantedCommands: [],
      });
    },
  );
});
