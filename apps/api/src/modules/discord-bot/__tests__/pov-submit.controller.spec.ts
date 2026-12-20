import { GuildRole } from '@guild/shared/enums';

import { JwtAuthGuard, MemberGuard } from '../../../common';
import { guardsOf } from '../../../__tests__/guards-of';
import { PovSubmitController } from '../pov-submit.controller';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

describe('PovSubmitController', () => {
  it('needs a signed-in current member', () => {
    expect(guardsOf(PovSubmitController)).toEqual([JwtAuthGuard, MemberGuard]);
  });

  it('hands the caller and body to submitAndPost and returns its outcome', async () => {
    const outcome = { posted: true, pov: { id: 'p1' } };
    const announcer = { submitAndPost: jest.fn().mockResolvedValue(outcome) };
    const controller = new PovSubmitController(announcer as never);
    const member = { memberId: 'm1', role: GuildRole.MEMBER, capabilities: [] };
    const body = { sessionId: 's1', matchIndex: 1, url: 'https://youtu.be/x' };

    await expect(controller.submit(GUILD, member, body as never)).resolves.toBe(
      outcome,
    );
    expect(announcer.submitAndPost).toHaveBeenCalledWith(GUILD, member, body);
  });
});
