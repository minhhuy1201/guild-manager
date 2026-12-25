import { BadRequestException, Logger } from '@nestjs/common';
import {
  ClassChangeConfidence,
  GuildClass,
  GuildRole,
} from '@guild/shared/enums';

import { FixedClock, TOKEN_TYPE } from '../../../common';
import { vn } from '../../../__tests__/vn-date';
import {
  ANNOUNCEMENT_ATTENDANCE_ID,
  ANNOUNCEMENT_AUTO_ATTEND_ID,
  ANNOUNCEMENT_BOND_ID,
  ANNOUNCEMENT_LEAVE_ID,
  AUTO_ATTEND_OFF_ID,
  AUTO_ATTEND_ON_ID,
  encodeSurveyFillId,
  encodeSurveyLevelId,
  encodeSurveySelectId,
  encodeTeamNoticeRetryId,
} from '../custom-id';
import { INTERACTION_RESPONSE_TYPE, MESSAGE_FLAG } from '../discord.constants';
import { waitUntil } from '@vercel/functions';

import { INSIGHT_REMOVED, InteractionRouter } from '../interaction-router';
import { interactionSchema } from '../interaction.schema';

/** The active Guild every call in this spec acts in. */
const GUILD = 'giang-ho';

/** A second Guild, where the member of a cross-Guild alert lives. */
const OTHER_GUILD = 'lon-ton';

jest.mock('@vercel/functions', () => ({ waitUntil: jest.fn() }));

/** Every button test below lands on this one sentence, so it is written once. */
const NOT_LINKED =
  'Bạn chưa được gán nhân vật nào. Nhờ ADMIN thêm Discord ID của bạn.';

/**
 * Build a router over stubbed collaborators.
 * @param resolve - What ActorResolver.resolve returns; the /ping path never reaches it
 * @returns The router under test
 */
function makeRouter(resolve: unknown = null): InteractionRouter {
  return new InteractionRouter(
    {} as never,
    {} as never,
    {} as never,
    { resolve: jest.fn().mockResolvedValue(resolve) } as never,
    { get: jest.fn().mockReturnValue('') } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { record: jest.fn().mockResolvedValue(undefined) } as never,
    {} as never,
  );
}

describe('InteractionRouter', () => {
  it('trả PONG cho gói PING', async () => {
    await expect(makeRouter().route({ type: 1 })).resolves.toEqual({
      type: INTERACTION_RESPONSE_TYPE.pong,
    });
  });

  it('trả gợi ý type 8 cho autocomplete của /pov', async () => {
    const recentMatches = jest.fn().mockResolvedValue([
      {
        sessionId: 'gw-2026-12-13',
        matchIndex: 1,
        label: 'GW 13/12 · trận 1',
      },
    ]);
    const router = new InteractionRouter(
      {} as never,
      {} as never,
      {} as never,
      {
        resolve: jest.fn().mockResolvedValue({
          actor: { role: GuildRole.MEMBER },
          character: { guildId: GUILD },
          guildId: GUILD,
        }),
      } as never,
      { get: jest.fn().mockReturnValue('') } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { recentMatches } as never,
      {} as never,
      { record: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );

    const reply = await router.route({
      type: 4,
      data: {
        name: 'pov',
        options: [{ name: 'tran', value: '13', focused: true }],
      },
      member: { user: { id: '111' } },
    });

    expect(recentMatches).toHaveBeenCalledWith(GUILD, '13');
    expect(reply).toEqual({
      type: 8,
      data: {
        choices: [{ name: 'GW 13/12 · trận 1', value: 'gw-2026-12-13:1' }],
      },
    });
  });

  it('gọi đúng lệnh theo tên', async () => {
    const reply = await makeRouter().route({
      type: 2,
      channel_id: '424242',
      application_id: '777',
      token: 'interaction-token',
      data: { name: 'ping' },
    });

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: { content: 'Pong! Bot đang chạy.' },
    });
  });

  it('lệnh không còn tồn tại thì bảo tải lại Discord và ghi log', async () => {
    // Errors used to escape as a 500. Discord now has to receive a 200 with a sentence, or all it
    // shows is "the application did not respond" - the detail still sits in the router's log.
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const reply = await makeRouter().route({
      type: 2,
      channel_id: '424242',
      application_id: '777',
      token: 'interaction-token',
      data: { name: 'khong-ton-tai' },
    });

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: {
        content:
          'Lệnh /khong-ton-tai không còn dùng được. Tải lại Discord (Ctrl+R) để cập nhật danh sách lệnh.',
        flags: MESSAGE_FLAG.ephemeral,
      },
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('khong-ton-tai'));
    warn.mockRestore();
  });

  it('/cau-hinh-kenh đã gỡ thì chỉ tới Thiết lập, chỉ người gõ thấy', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const reply = await makeRouter().route({
      type: 2,
      channel_id: '424242',
      application_id: '777',
      token: 'interaction-token',
      data: {
        name: 'cau-hinh-kenh',
        options: [{ name: 'muc-dich', value: 'POV' }],
      },
    });

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: {
        content:
          'Lệnh này đã gỡ. Chọn kênh trên web: Thiết lập, tab "Bang hội".',
        flags: MESSAGE_FLAG.ephemeral,
      },
    });
    warn.mockRestore();
  });

  // This button appears on both /thong-bao and the attendance nudge - each one a message for the
  // whole guild, so updateMessage would let the first person to press it erase that message for
  // everyone.
  it('nút trên tin gửi cả bang mở một message riêng, không ghi đè tin đó', async () => {
    const reply = await makeRouter().route({
      type: 3,
      application_id: '777',
      token: 'interaction-token',
      data: { custom_id: ANNOUNCEMENT_ATTENDANCE_ID },
      member: { user: { id: '111' } },
    });

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
    });
  });

  // The /diem-danh-ho board is a public message: refusing through updateMessage would let an
  // outsider wipe the channel's board, so a refusal is always private. The board is only redrawn
  // once the write succeeds.
  it('bấm nút mà bị từ chối thì nhận tin riêng, không ghi đè bảng', async () => {
    const reply = await makeRouter().route({
      type: 3,
      application_id: '777',
      token: 'interaction-token',
      data: { custom_id: 'dd:session-1:char-1:1' },
      member: { user: { id: '111' } },
    });

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
    });
  });

  describe('nút Insight của tin POV cũ', () => {
    const press = (customId: string) => ({
      type: 3 as const,
      application_id: '777',
      token: 'interaction-token',
      data: { custom_id: customId },
      member: { user: { id: '111' } },
    });

    it.each(['pov:insight:p1', 'pov:insight:'])(
      'trả riêng "Insight đã bỏ." cho %s',
      async (customId) => {
        const reply = await makeRouter().route(press(customId));

        expect(reply).toEqual({
          type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
          data: { content: INSIGHT_REMOVED, flags: MESSAGE_FLAG.ephemeral },
        });
        expect(INSIGHT_REMOVED).toBe('Insight đã bỏ.');
      },
    );
  });

  describe('nút gửi lại Team notice', () => {
    const PRESS = {
      type: 3 as const,
      application_id: '777',
      token: 'interaction-token',
      data: {
        custom_id: encodeTeamNoticeRetryId({
          sessionId: 'session-1',
          characterId: 'onyx',
          matchIndexes: [1, 2],
        }),
      },
      member: { user: { id: '111' } },
    };

    /** A report where both notices of the press went out. */
    const SENT = {
      sentCount: 2,
      totalCount: 2,
      blocked: [],
      missingDiscordId: [],
      notPresent: [],
      unsent: [],
    };

    /**
     * A router whose Team notice service and Discord client are stubs.
     * @param resolved - What ActorResolver.resolve returns
     * @returns The router with the stubs, for assertions
     */
    function retryRouter(
      resolved: unknown,
      memberRow: unknown = { id: 'onyx', guildId: OTHER_GUILD },
      notifyMembers = jest.fn().mockResolvedValue(SENT),
    ) {
      const edit = jest.fn().mockResolvedValue(undefined);
      const record = jest.fn().mockResolvedValue(undefined);
      const router = new InteractionRouter(
        {} as never,
        {} as never,
        { findById: jest.fn().mockResolvedValue(memberRow) } as never,
        { resolve: jest.fn().mockResolvedValue(resolved) } as never,
        { get: jest.fn().mockReturnValue('') } as never,
        {} as never,
        {} as never,
        { editOriginalResponse: edit } as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        { notifyMembers } as never,
        {} as never,
        {} as never,
        { record } as never,
        {} as never,
      );

      return { router, edit, notifyMembers, record };
    }

    /** Wait for the deferred follow-up the press started. */
    async function settleDeferred() {
      const calls = (waitUntil as jest.Mock).mock.calls;
      await (calls[calls.length - 1] as [Promise<void>])[0];
    }

    const adminResolved = (character: unknown = null) => ({
      actor: { sub: '111', role: GuildRole.ADMIN, type: TOKEN_TYPE.access },
      character,
      guildId: GUILD,
    });

    beforeEach(() => {
      (waitUntil as jest.Mock).mockClear();
    });

    it('người chưa gán nhân vật bị từ chối riêng, không gửi gì', async () => {
      const { router, notifyMembers } = retryRouter(null);

      const reply = await router.route(PRESS);

      expect(reply).toEqual({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
      });
      expect(notifyMembers).not.toHaveBeenCalled();
    });

    it('thành viên không có quyền xếp team bị từ chối, không gửi gì', async () => {
      const { router, notifyMembers } = retryRouter({
        actor: { sub: '111', role: GuildRole.MEMBER, type: TOKEN_TYPE.access },
        character: {
          guildId: GUILD,
          id: 'meo-beo',
          name: 'Mèo Béo',
          discordId: '111',
        },
      });

      const reply = await router.route(PRESS);

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: { flags: MESSAGE_FLAG.ephemeral },
      });
      expect(waitUntil).not.toHaveBeenCalled();
      expect(notifyMembers).not.toHaveBeenCalled();
    });

    it('admin bấm thì trả lời trễ, gửi lại đúng người và trận rồi sửa câu trả lời', async () => {
      const { router, edit, notifyMembers } = retryRouter(
        {
          actor: { sub: '111', role: GuildRole.ADMIN, type: TOKEN_TYPE.access },
          character: null,
          guildId: GUILD,
        },
        { id: 'onyx', guildId: GUILD },
      );

      const reply = await router.route(PRESS);
      const calls = (waitUntil as jest.Mock).mock.calls;
      await (calls[calls.length - 1] as [Promise<void>])[0];

      expect(reply).toEqual({
        type: INTERACTION_RESPONSE_TYPE.deferredChannelMessageWithSource,
        data: { flags: MESSAGE_FLAG.ephemeral },
      });
      expect(notifyMembers).toHaveBeenCalledWith(GUILD, 'session-1', [
        { characterId: 'onyx', matchIndex: 1 },
        { characterId: 'onyx', matchIndex: 2 },
      ]);
      expect(edit).toHaveBeenCalledWith('777', 'interaction-token', {
        content: '✅ Đã gửi lại 2 tin.',
      });
    });

    it('admin bấm cảnh báo của bang khác thì gửi theo bang của member và ghi nhật ký bang đó', async () => {
      const { router, notifyMembers, record, edit } = retryRouter(
        adminResolved({ guildId: GUILD, id: 'a', name: 'A', discordId: '111' }),
      );

      await router.route(PRESS);
      await settleDeferred();

      expect(notifyMembers).toHaveBeenCalledWith(
        OTHER_GUILD,
        'session-1',
        expect.any(Array),
      );
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({
          guildId: OTHER_GUILD,
          result: 'SUCCESS',
          targetId: 'onyx',
        }),
      );
      expect(edit).toHaveBeenCalled();
    });

    it('rescue admin (không có dòng nhân vật) bấm cảnh báo của bang khác cũng gửi theo bang của member', async () => {
      const { router, notifyMembers } = retryRouter(adminResolved(null));

      await router.route(PRESS);
      await settleDeferred();

      expect(notifyMembers).toHaveBeenCalledWith(
        OTHER_GUILD,
        'session-1',
        expect.any(Array),
      );
    });

    it.each([GuildRole.MEMBER, GuildRole.MANAGER])(
      '%s bấm cảnh báo của bang khác vẫn dùng bang của chính mình',
      async (role) => {
        const { router, notifyMembers } = retryRouter({
          actor: {
            sub: '111',
            role,
            type: TOKEN_TYPE.access,
            grants: [],
          },
          character: { guildId: GUILD, id: 'a', name: 'A', discordId: '111' },
          guildId: GUILD,
        });

        await router.route(PRESS);

        // Either refused outright (no Capability) or sent in the presser's own Guild, never the member's.
        const calls = notifyMembers.mock.calls as unknown[][];
        for (const call of calls) expect(call[0]).toBe(GUILD);
      },
    );

    it('gửi thất bại thì không ghi SUCCESS', async () => {
      const { router, record, edit } = retryRouter(
        adminResolved(),
        undefined,
        jest.fn().mockRejectedValue(new BadRequestException('Hỏng')),
      );

      await router.route(PRESS);
      await settleDeferred();

      expect(record).not.toHaveBeenCalledWith(
        expect.objectContaining({ result: 'SUCCESS' }),
      );
      expect(edit).toHaveBeenCalledWith('777', 'interaction-token', {
        content: 'Hỏng',
      });
    });

    it('member đã chuyển bang: báo rõ ràng, không lỗi 500', async () => {
      const { router, edit } = retryRouter(
        adminResolved(),
        undefined,
        jest
          .fn()
          .mockRejectedValue(
            new BadRequestException('Không tìm thấy trận đánh này.'),
          ),
      );

      await router.route(PRESS);
      await settleDeferred();

      expect(edit).toHaveBeenCalledWith('777', 'interaction-token', {
        content: 'Không tìm thấy trận đánh này.',
      });
    });
  });

  describe('lệnh trả lời trễ', () => {
    const ADMIN = {
      actor: { sub: '111', role: GuildRole.ADMIN, type: TOKEN_TYPE.access },
      character: {
        guildId: GUILD,
        id: 'meo-beo-k7ma3x',
        name: 'Mèo Béo',
        discordId: '111',
      },
    };

    const COMMAND = {
      type: 2 as const,
      channel_id: '424242',
      application_id: '777',
      token: 'interaction-token',
      data: { name: 'nhac-diem-danh' },
      member: { user: { id: '111' } },
    };

    /**
     * A router whose reminder run and Discord client are stubs.
     * @param run - What ReminderService.run does
     * @param resolved - What ActorResolver.resolve returns
     * @returns The router with the stubs, for assertions
     */
    function deferredRouter(run: jest.Mock, resolved: unknown = ADMIN) {
      const edit = jest.fn().mockResolvedValue(undefined);
      const router = new InteractionRouter(
        {} as never,
        {} as never,
        {} as never,
        { resolve: jest.fn().mockResolvedValue(resolved) } as never,
        { get: jest.fn().mockReturnValue('') } as never,
        {} as never,
        { run } as never,
        { editOriginalResponse: edit } as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        { record: jest.fn().mockResolvedValue(undefined) } as never,
        {} as never,
      );

      return { router, edit };
    }

    /**
     * Wait for the background promise the router handed to `waitUntil`.
     * @returns Resolves once the background work finished
     */
    async function backgroundDone(): Promise<void> {
      const calls = (waitUntil as jest.Mock).mock.calls;

      await (calls[calls.length - 1] as [Promise<void>])[0];
    }

    beforeEach(() => {
      (waitUntil as jest.Mock).mockClear();
    });

    it('bị từ chối thì trả lời ngay và không chạy nền', async () => {
      const { router, edit } = deferredRouter(jest.fn(), null);

      const reply = await router.route(COMMAND);

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      });
      expect(waitUntil).not.toHaveBeenCalled();
      expect(edit).not.toHaveBeenCalled();
    });

    it('được phép thì trả type 5 ephemeral, không kèm việc nền trong body', async () => {
      const { router } = deferredRouter(
        jest.fn().mockResolvedValue({ status: 'nothing-due' }),
      );

      const reply = await router.route(COMMAND);

      expect(reply).toEqual({
        type: INTERACTION_RESPONSE_TYPE.deferredChannelMessageWithSource,
        data: { flags: MESSAGE_FLAG.ephemeral },
      });
      await backgroundDone();
    });

    it('việc nền xong thì sửa câu trả lời gốc bằng kết quả', async () => {
      const { router, edit } = deferredRouter(
        jest.fn().mockResolvedValue({
          status: 'sent',
          sessionCount: 2,
          missingCount: 5,
          unlinked: [],
        }),
      );

      await router.route(COMMAND);
      await backgroundDone();

      expect(edit).toHaveBeenCalledWith('777', 'interaction-token', {
        content: 'Đã nhắc 5 người cho 2 ngày đánh.',
      });
    });

    it('việc nền lỗi thì sửa câu trả lời gốc thành câu lỗi chung', async () => {
      const { router, edit } = deferredRouter(
        jest.fn().mockRejectedValue(new Error('boom')),
      );

      await router.route(COMMAND);
      await backgroundDone();

      expect(edit).toHaveBeenCalledWith('777', 'interaction-token', {
        content: 'Có lỗi xảy ra. Thử lại sau hoặc điểm danh trên web.',
      });
    });

    it('sửa câu trả lời gốc lỗi thì chỉ ghi log, không ném ra ngoài waitUntil', async () => {
      const { router, edit } = deferredRouter(
        jest.fn().mockResolvedValue({ status: 'nothing-due' }),
      );

      edit.mockRejectedValue(new Error('Unknown Webhook'));

      await router.route(COMMAND);

      await expect(backgroundDone()).resolves.toBeUndefined();
    });
  });

  describe('xin nghỉ', () => {
    const MODAL_SUBMIT = {
      type: 5 as const,
      data: {
        custom_id: 'modal:nghi-phep',
        components: [
          { component: { custom_id: 'tu-ngay', value: '05/10' } },
          { component: { custom_id: 'den-ngay', value: '12/10' } },
          { component: { custom_id: 'ly-do', value: '' } },
        ],
      },
      member: { user: { id: '111' } },
    };

    /** A router whose leave service and clock are real enough for the modal path. */
    function leaveRouter(create: jest.Mock): InteractionRouter {
      return new InteractionRouter(
        {} as never,
        {} as never,
        {} as never,
        {
          resolve: jest.fn().mockResolvedValue({
            actor: {
              sub: '111',
              role: GuildRole.MEMBER,
              type: TOKEN_TYPE.access,
            },
            character: {
              guildId: GUILD,
              id: 'meo-beo',
              name: 'Mèo Béo',
              discordId: '111',
            },
          }),
        } as never,
        { get: jest.fn().mockReturnValue('') } as never,
        {} as never,
        {} as never,
        {} as never,
        { create } as never,
        {} as never,
        {} as never,
        new FixedClock(vn('2026-10-04T12:00')),
        {} as never,
        {} as never,
        {} as never,
        { record: jest.fn().mockResolvedValue(undefined) } as never,
        {} as never,
      );
    }

    it('bấm nút Xin nghỉ mở modal, không gửi tin mới', async () => {
      const reply = await leaveRouter(jest.fn()).route({
        type: 3,
        application_id: '777',
        token: 'interaction-token',
        data: { custom_id: ANNOUNCEMENT_LEAVE_ID },
        member: { user: { id: '111' } },
      });

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.modal,
        data: { custom_id: 'modal:nghi-phep', title: 'Xin nghỉ' },
      });
    });

    it('submit modal đi đúng service với ô lý do rỗng là null', async () => {
      const create = jest
        .fn()
        .mockResolvedValue({ startDate: '2026-10-05', endDate: '2026-10-12' });

      const reply = await leaveRouter(create).route(MODAL_SUBMIT);

      expect(create).toHaveBeenCalledWith(
        GUILD,
        {
          characterId: 'meo-beo',
          startDate: '2026-10-05',
          endDate: '2026-10-12',
          reason: null,
        },
        expect.objectContaining({ sub: '111' }),
      );
      expect(reply).toEqual({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: {
          content: 'Đã khai nghỉ 05/10 - 12/10.',
          flags: MESSAGE_FLAG.ephemeral,
        },
      });
    });

    it('modal có custom_id lạ thì báo nút cũ, không lỗi 500', async () => {
      const create = jest.fn();

      const reply = await leaveRouter(create).route({
        ...MODAL_SUBMIT,
        data: { ...MODAL_SUBMIT.data, custom_id: 'modal:cu' },
      });

      expect(create).not.toHaveBeenCalled();
      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: { flags: MESSAGE_FLAG.ephemeral },
      });
    });
  });
  describe('tự động điểm danh', () => {
    const LINKED = {
      actor: { sub: '111', role: GuildRole.MEMBER, type: TOKEN_TYPE.access },
      character: {
        guildId: GUILD,
        id: 'meo-beo',
        name: 'Mèo Béo',
        discordId: '111',
      },
    };
    const ENABLED_AT = vn('2026-10-20T08:00').toISOString();
    const OFF = { enabled: false, enabledAt: null };
    const ON = { enabled: true, enabledAt: ENABLED_AT };
    const press = (customId: string) => ({
      type: 3 as const,
      application_id: '777',
      token: 'interaction-token',
      data: { custom_id: customId },
      member: { user: { id: '111' } },
    });

    /** A router whose Auto-attend service is a pair of stubs. */
    function autoRouter(
      autoAttend: { status?: jest.Mock; set?: jest.Mock },
      resolve: unknown = LINKED,
    ): InteractionRouter {
      return new InteractionRouter(
        {} as never,
        {} as never,
        {} as never,
        { resolve: jest.fn().mockResolvedValue(resolve) } as never,
        { get: jest.fn().mockReturnValue('') } as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        autoAttend as never,
        {} as never,
        new FixedClock(vn('2026-10-27T12:00')),
        {} as never,
        {} as never,
        {} as never,
        { record: jest.fn().mockResolvedValue(undefined) } as never,
        {} as never,
      );
    }

    it('bấm nút khi đang tắt mở tin riêng có cảnh báo và nút Bật', async () => {
      const reply = await autoRouter({
        status: jest.fn().mockResolvedValue(OFF),
      }).route(press(ANNOUNCEMENT_AUTO_ATTEND_ID));

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: {
          flags: MESSAGE_FLAG.ephemeral,
          components: [
            {
              components: [{ label: 'Bật', custom_id: AUTO_ATTEND_ON_ID }],
            },
          ],
        },
      });
      const content = (reply as { data: { content: string } }).data.content;
      expect(content).toContain('tự động điểm danh **CÓ**');
      expect(content).toContain('**KHÔNG**');
    });

    it('bấm nút khi đang bật nói bật từ ngày nào và có nút Tắt', async () => {
      const reply = await autoRouter({
        status: jest.fn().mockResolvedValue(ON),
      }).route(press(ANNOUNCEMENT_AUTO_ATTEND_ID));

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: {
          content: 'Bạn đang bật tự động điểm danh từ 20/10.',
          flags: MESSAGE_FLAG.ephemeral,
          components: [
            {
              components: [{ label: 'Tắt', custom_id: AUTO_ATTEND_OFF_ID }],
            },
          ],
        },
      });
    });

    it('bấm Bật bật cho nhân vật của người bấm rồi viết lại tin tại chỗ', async () => {
      const set = jest.fn().mockResolvedValue(ON);

      const reply = await autoRouter({ set }).route(press(AUTO_ATTEND_ON_ID));

      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ sub: '111' }),
        true,
      );
      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.updateMessage,
        data: {
          content: 'Bạn đang bật tự động điểm danh từ 20/10.',
          components: [{ components: [{ custom_id: AUTO_ATTEND_OFF_ID }] }],
        },
      });
    });

    it('bấm Tắt tắt rồi viết lại tin với nút Bật', async () => {
      const set = jest.fn().mockResolvedValue(OFF);

      const reply = await autoRouter({ set }).route(press(AUTO_ATTEND_OFF_ID));

      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ sub: '111' }),
        false,
      );
      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.updateMessage,
        data: {
          components: [{ components: [{ custom_id: AUTO_ATTEND_ON_ID }] }],
        },
      });
    });

    it('bấm lại nút Bật cũ khi đã bật thì tin hiện trạng thái thật', async () => {
      // The service answers an already-on switch with the running period, so a stale press reads
      // as "on since 20/10" rather than as an error.
      const reply = await autoRouter({
        set: jest.fn().mockResolvedValue(ON),
      }).route(press(AUTO_ATTEND_ON_ID));

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.updateMessage,
        data: { content: 'Bạn đang bật tự động điểm danh từ 20/10.' },
      });
    });

    it.each([
      ['nút mở bảng', ANNOUNCEMENT_AUTO_ATTEND_ID],
      ['nút Bật', AUTO_ATTEND_ON_ID],
      ['nút Tắt', AUTO_ATTEND_OFF_ID],
    ])(
      'người chưa được gán nhân vật bấm %s thì nhận tin riêng, không ghi đè bảng',
      async (_name, customId) => {
        const status = jest.fn();
        const set = jest.fn();

        const reply = await autoRouter({ status, set }, null).route(
          press(customId),
        );

        expect(reply).toEqual({
          type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
          data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
        });
        expect(status).not.toHaveBeenCalled();
        expect(set).not.toHaveBeenCalled();
      },
    );

    it('admin cứu hộ không có nhân vật nhận cùng lời từ chối như /diem-danh', async () => {
      const reply = await autoRouter(
        { status: jest.fn() },
        { actor: LINKED.actor, character: null },
      ).route(press(ANNOUNCEMENT_AUTO_ATTEND_ID));

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: { flags: MESSAGE_FLAG.ephemeral },
      });
    });

    it('custom_id lạ trên tin cũ nhận lời báo nút cũ, không lỗi', async () => {
      const reply = await autoRouter({}).route(press('auto:khong-ro'));

      expect(reply).toMatchObject({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: { flags: MESSAGE_FLAG.ephemeral },
      });
    });
  });
});

describe('InteractionRouter - khảo sát lưu phái', () => {
  const SURVEY_ID = 'cl9x0survey';
  const LINKED = {
    actor: { sub: '111', role: GuildRole.MEMBER, type: TOKEN_TYPE.access },
    character: {
      guildId: GUILD,
      id: 'meo-beo',
      name: 'Mèo Béo',
      discordId: '111',
    },
  };
  const SURVEY = {
    id: SURVEY_ID,
    title: 'Update 06/11',
    closesAt: vn('2026-11-05T23:59').toISOString(),
    isOpen: true,
  };
  const memberRow = (answer: unknown = null) => ({
    id: 'meo-beo',
    name: 'Mèo Béo',
    guildClass: GuildClass.TO_VAN,
    answer,
  });
  const press = (customId: string, values?: string[]) => ({
    type: 3 as const,
    application_id: '777',
    token: 'interaction-token',
    data: { custom_id: customId, ...(values ? { values } : {}) },
    member: { user: { id: '111' } },
  });

  type Reply = {
    type: number;
    data: {
      content: string;
      flags?: number;
      components?: {
        components: {
          custom_id: string;
          label?: string;
          options?: unknown[];
        }[];
      }[];
    };
  };

  function surveyRouter(opts: {
    view?: unknown;
    answer?: jest.Mock;
    resolve?: unknown;
  }): InteractionRouter {
    const view = opts.view ?? { survey: SURVEY, members: [memberRow()] };

    return new InteractionRouter(
      {} as never,
      {} as never,
      {} as never,
      {
        resolve: jest
          .fn()
          .mockResolvedValue(
            opts.resolve === undefined ? LINKED : opts.resolve,
          ),
      } as never,
      { get: jest.fn().mockReturnValue('') } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        panelFor: jest
          .fn()
          .mockImplementation((_guildId: string, surveyId: string) => {
            const { survey, members } = view as {
              survey: typeof SURVEY | null;
              members: ReturnType<typeof memberRow>[];
            };
            const member = members[0];

            return Promise.resolve(
              survey?.id === surveyId && member
                ? {
                    survey,
                    fromClass: member.guildClass,
                    answer: member.answer,
                  }
                : null,
            );
          }),
        answer: opts.answer ?? jest.fn(),
      } as never,
      new FixedClock(vn('2026-11-01T12:00')),
      {} as never,
      {} as never,
      {} as never,
      { record: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );
  }

  it('nút Điền khảo sát mở tin riêng có phái hiện tại, chưa điền và menu chọn', async () => {
    const reply = (await surveyRouter({}).route(
      press(encodeSurveyFillId(SURVEY_ID)),
    )) as Reply;

    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.channelMessageWithSource);
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('Tố Vấn');
    expect(reply.data.content).toContain('chưa điền');

    const select = reply.data.components![0].components[0];

    expect(select.custom_id).toBe(encodeSurveySelectId(SURVEY_ID));
    expect(select.options).toHaveLength(Object.values(GuildClass).length);
    expect(select.options).not.toContainEqual(
      expect.objectContaining({ value: GuildClass.TO_VAN }),
    );
  });

  it('mở lại bảng thì hiện câu đã lưu', async () => {
    const saved = {
      kind: 'CHANGE',
      fromClass: GuildClass.TO_VAN,
      targetClass: GuildClass.HUYET_HA,
      confidence: 'SURE',
    };
    const reply = (await surveyRouter({
      view: { survey: SURVEY, members: [memberRow(saved)] },
    }).route(press(encodeSurveyFillId(SURVEY_ID)))) as Reply;

    expect(reply.data.content).toContain('Chuyển sang Huyết Hà');
    expect(reply.data.content).toContain('Chắc chắn');
  });

  it('chọn Giữ nguyên lưu ngay và viết lại bảng với dòng xác nhận', async () => {
    const answer = jest
      .fn()
      .mockResolvedValue({ kind: 'KEEP', fromClass: GuildClass.TO_VAN });
    const reply = (await surveyRouter({ answer }).route(
      press(encodeSurveySelectId(SURVEY_ID), ['KEEP']),
    )) as Reply;

    expect(answer).toHaveBeenCalledWith(GUILD, SURVEY_ID, LINKED.actor, {
      kind: 'KEEP',
    });
    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.updateMessage);
    expect(reply.data.content).toContain('Đã lưu');
    expect(reply.data.content).toContain('Giữ nguyên');
  });

  it('chọn một phái chưa lưu, chỉ viết lại bảng với hai nút mức độ', async () => {
    const answer = jest.fn();
    const reply = (await surveyRouter({ answer }).route(
      press(encodeSurveySelectId(SURVEY_ID), [GuildClass.HUYET_HA]),
    )) as Reply;

    expect(answer).not.toHaveBeenCalled();
    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.updateMessage);
    expect(reply.data.content).toContain('Huyết Hà');

    const buttons = reply.data.components![1].components;

    expect(buttons.map((button) => button.label)).toEqual([
      'Chắc chắn',
      'Đang cân nhắc',
    ]);
    expect(buttons[0].custom_id).toBe(
      encodeSurveyLevelId({
        surveyId: SURVEY_ID,
        targetClass: GuildClass.HUYET_HA,
        confidence: ClassChangeConfidence.SURE,
      }),
    );
  });

  it('bấm nút mức độ lưu đúng phái và mức độ rồi hiện xác nhận', async () => {
    const answer = jest.fn().mockResolvedValue({
      kind: 'CHANGE',
      fromClass: GuildClass.TO_VAN,
      targetClass: GuildClass.HUYET_HA,
      confidence: 'CONSIDERING',
    });
    const reply = (await surveyRouter({ answer }).route(
      press(
        encodeSurveyLevelId({
          surveyId: SURVEY_ID,
          targetClass: GuildClass.HUYET_HA,
          confidence: ClassChangeConfidence.CONSIDERING,
        }),
      ),
    )) as Reply;

    expect(answer).toHaveBeenCalledWith(GUILD, SURVEY_ID, LINKED.actor, {
      kind: 'CHANGE',
      targetClass: GuildClass.HUYET_HA,
      confidence: ClassChangeConfidence.CONSIDERING,
    });
    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.updateMessage);
    expect(reply.data.content).toContain('Đã lưu');
    expect(reply.data.content).toContain('Đang cân nhắc');
    // The confidence buttons are gone once the answer is saved.
    expect(reply.data.components).toHaveLength(1);
  });

  it('lời từ chối của service (trùng phái, hết hạn) ra tin riêng, không ghi đè bảng', async () => {
    const answer = jest
      .fn()
      .mockRejectedValue(
        new BadRequestException('Phái muốn chuyển phải khác phái hiện tại.'),
      );
    const reply = (await surveyRouter({ answer }).route(
      press(
        encodeSurveyLevelId({
          surveyId: SURVEY_ID,
          targetClass: GuildClass.TO_VAN,
          confidence: ClassChangeConfidence.SURE,
        }),
      ),
    )) as Reply;

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: {
        content: 'Phái muốn chuyển phải khác phái hiện tại.',
        flags: MESSAGE_FLAG.ephemeral,
      },
    });
  });

  it.each([
    [
      'đợt đã đóng',
      { survey: { ...SURVEY, isOpen: false }, members: [memberRow()] },
    ],
    [
      'đợt khác đang mở',
      { survey: { ...SURVEY, id: 'other' }, members: [memberRow()] },
    ],
    ['chưa có đợt nào', { survey: null, members: [memberRow()] }],
  ])('nút của %s nhận tin riêng nói đợt đã đóng', async (_name, view) => {
    const answer = jest.fn();
    const reply = (await surveyRouter({ view, answer }).route(
      press(encodeSurveyFillId(SURVEY_ID)),
    )) as Reply;

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('đã đóng');
    expect(answer).not.toHaveBeenCalled();
  });

  it('chọn trên bảng của đợt đã đóng không lưu gì', async () => {
    const answer = jest.fn();
    const reply = (await surveyRouter({
      view: { survey: { ...SURVEY, isOpen: false }, members: [memberRow()] },
      answer,
    }).route(press(encodeSurveySelectId(SURVEY_ID), ['KEEP']))) as Reply;

    expect(answer).not.toHaveBeenCalled();
    expect(reply.data.content).toContain('đã đóng');
  });

  it('tài khoản chưa liên kết nhận tin riêng nói chưa liên kết', async () => {
    const reply = (await surveyRouter({ resolve: null }).route(
      press(encodeSurveyFillId(SURVEY_ID)),
    )) as Reply;

    expect(reply).toEqual({
      type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
      data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
    });
  });

  it('giá trị menu lạ nhận tin riêng báo bảng cũ, không lưu', async () => {
    const answer = jest.fn();
    const reply = (await surveyRouter({ answer }).route(
      press(encodeSurveySelectId(SURVEY_ID), ['PHAI_LA']),
    )) as Reply;

    expect(answer).not.toHaveBeenCalled();
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('không còn dùng được');
  });

  it('custom_id khảo sát lạ không làm hỏng, nhận tin riêng', async () => {
    const reply = (await surveyRouter({}).route(
      press('cs:muc:chi-co-hai'),
    )) as Reply;

    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
  });
});

describe('InteractionRouter - Nhất Tuyến Khiên', () => {
  const OWN = { id: 'meo-beo', guildId: GUILD, discordId: '111' };
  const LINKED = {
    actor: { sub: '111', role: GuildRole.MEMBER, type: TOKEN_TYPE.access },
    character: OWN,
  };
  /** Members the app knows, by Discord ID. */
  const ROWS: Record<string, unknown> = {
    '111': OWN,
    '222': { id: 'onyx', guildId: GUILD, discordId: '222' },
    '333': { id: 'sen', guildId: OTHER_GUILD, discordId: '333' },
  };
  const bondOf = (characterId: string, name: string) => ({
    characterId,
    name,
    guildClass: GuildClass.TO_VAN,
  });
  const ONYX = bondOf('onyx', 'Onyx');
  /** Declared on the web: nothing about it says whether the member has a Discord ID. */
  const NO_DISCORD = bondOf('vo-danh', 'Vô Danh');

  interface Reply {
    type: number;
    data: {
      content: string;
      flags?: number;
      allowed_mentions?: unknown;
      components?: {
        components: {
          type: number;
          custom_id: string;
          max_values?: number;
          default_values?: unknown;
          options?: { label: string; value: string }[];
        }[];
      }[];
    };
  }

  /** A router whose Bonds service is a set of stubs. */
  function bondRouter(
    bonds: { listOwn?: jest.Mock; add?: jest.Mock; remove?: jest.Mock },
    resolve: unknown = LINKED,
    findByDiscordIds: jest.Mock = jest.fn((ids: string[]) =>
      Promise.resolve(ids.flatMap((id) => ROWS[id] ?? [])),
    ),
  ): InteractionRouter {
    return new InteractionRouter(
      {} as never,
      {} as never,
      {
        findByDiscordId: jest.fn((id: string) =>
          Promise.resolve(ROWS[id] ?? null),
        ),
        findByDiscordIds,
      } as never,
      { resolve: jest.fn().mockResolvedValue(resolve) } as never,
      { get: jest.fn().mockReturnValue('https://example.test') } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      bonds as never,
    );
  }

  /** A press or a selection, through the schema so what it drops is dropped here too. */
  const press = (customId: string, values?: string[], bots: string[] = []) =>
    interactionSchema.parse({
      type: 3,
      application_id: '777',
      token: 'interaction-token',
      data: {
        custom_id: customId,
        ...(values ? { values } : {}),
        ...(bots.length
          ? {
              resolved: {
                users: Object.fromEntries(
                  bots.map((id) => [id, { bot: true }]),
                ),
              },
            }
          : {}),
      },
      member: { user: { id: '111' } },
    });

  const send = async (
    router: InteractionRouter,
    interaction: ReturnType<typeof press>,
  ) => (await router.route(interaction)) as Reply;

  const controlsOf = (reply: Reply) =>
    (reply.data.components ?? []).flatMap((row) => row.components);

  it('bấm nút mở tin riêng mới có danh sách và hai ô chọn', async () => {
    const listOwn = jest.fn().mockResolvedValue([ONYX, NO_DISCORD]);

    const reply = await send(
      bondRouter({ listOwn }),
      press(ANNOUNCEMENT_BOND_ID),
    );

    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.channelMessageWithSource);
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
    expect(reply.data.content).toContain('Onyx');
    expect(reply.data.content).toContain('Vô Danh');
    expect(listOwn).toHaveBeenCalledWith(
      expect.objectContaining({ sub: '111' }),
    );

    const [add, remove] = controlsOf(reply);
    expect(add).toMatchObject({
      type: 5,
      custom_id: 'bond:them',
      max_values: 25,
    });
    expect(add.default_values).toBeUndefined();
    expect(remove).toMatchObject({ type: 3, custom_id: 'bond:go' });
    expect(remove.options?.map((option) => option.value)).toEqual([
      'onyx',
      'vo-danh',
    ]);
  });

  it('chưa có Bond nào thì không có ô gỡ', async () => {
    const reply = await send(
      bondRouter({ listOwn: jest.fn().mockResolvedValue([]) }),
      press(ANNOUNCEMENT_BOND_ID),
    );

    expect(controlsOf(reply).map((control) => control.custom_id)).toEqual([
      'bond:them',
    ]);
  });

  it('trên 25 Bond thì ô gỡ có 25 mục và bảng chỉ sang web', async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      bondOf(`m${index}`, `Thành viên ${index}`),
    );

    const reply = await send(
      bondRouter({ listOwn: jest.fn().mockResolvedValue(many) }),
      press(ANNOUNCEMENT_BOND_ID),
    );

    const [, remove] = controlsOf(reply);
    expect(remove.options).toHaveLength(25);
    expect(remove.max_values).toBe(25);
    expect(reply.data.content).toContain('Gỡ 5 người còn lại trên web');
    expect(reply.data.content).toContain('https://example.test/dang-nhap?');
  });

  it('danh sách rất dài vẫn nằm trong giới hạn tin của Discord', async () => {
    const many = Array.from({ length: 200 }, (_, index) =>
      bondOf(`m${index}`, `Thành viên có tên khá dài số ${index}`),
    );

    const reply = await send(
      bondRouter({ listOwn: jest.fn().mockResolvedValue(many) }),
      press(ANNOUNCEMENT_BOND_ID),
    );

    expect(reply.data.content.length).toBeLessThanOrEqual(2000);
    expect(reply.data.content).toContain('người nữa');
  });

  it('chọn lẫn hợp lệ và không hợp lệ: lưu người hợp lệ, nêu lý do từng loại, không ping', async () => {
    const add = jest.fn().mockResolvedValue([ONYX]);
    const findByDiscordIds = jest
      .fn()
      .mockResolvedValue([ROWS['222'], ROWS['333']]);

    const reply = await send(
      bondRouter({ add }, LINKED, findByDiscordIds),
      press('bond:them', ['222', '111', '999', '444', '333'], ['999']),
    );

    expect(findByDiscordIds).toHaveBeenCalledTimes(1);

    expect(add).toHaveBeenCalledWith(expect.objectContaining({ sub: '111' }), [
      'onyx',
    ]);
    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.updateMessage);
    expect(reply.data.content).toContain('<@111>: là chính bạn');
    expect(reply.data.content).toContain('<@999>: là bot');
    expect(reply.data.content).toContain('<@444>: chưa có trong app');
    expect(reply.data.content).toContain('<@333>: thuộc bang khác');
    expect(reply.data.content).not.toContain('<@222>');
    expect(reply.data.allowed_mentions).toEqual({ parse: [] });
    expect(controlsOf(reply).map((control) => control.custom_id)).toEqual([
      'bond:them',
      'bond:go',
    ]);
  });

  it('không ai hợp lệ thì không ghi gì, chỉ viết lại bảng kèm lý do', async () => {
    const add = jest.fn();

    const reply = await send(
      bondRouter({ add, listOwn: jest.fn().mockResolvedValue([]) }),
      press('bond:them', ['444']),
    );

    expect(add).not.toHaveBeenCalled();
    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.updateMessage);
    expect(reply.data.content).toContain('<@444>: chưa có trong app');
  });

  it('chọn ở ô gỡ thì gỡ rồi viết lại bảng', async () => {
    const remove = jest.fn().mockResolvedValue([]);

    const reply = await send(
      bondRouter({ remove }),
      press('bond:go', ['vo-danh']),
    );

    expect(remove).toHaveBeenCalledWith(
      expect.objectContaining({ sub: '111' }),
      ['vo-danh'],
    );
    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.updateMessage);
    expect(controlsOf(reply).map((control) => control.custom_id)).toEqual([
      'bond:them',
    ]);
  });

  it.each([
    ['nút mở bảng', ANNOUNCEMENT_BOND_ID, undefined],
    ['ô thêm', 'bond:them', ['222']],
    ['ô gỡ', 'bond:go', ['onyx']],
  ])(
    'người chưa gắn nhân vật dùng %s thì nhận tin riêng, không ghi gì',
    async (_name, customId, values) => {
      const bonds = { listOwn: jest.fn(), add: jest.fn(), remove: jest.fn() };

      const reply = await send(
        bondRouter(bonds, null),
        press(customId, values),
      );

      expect(reply).toEqual({
        type: INTERACTION_RESPONSE_TYPE.channelMessageWithSource,
        data: { content: NOT_LINKED, flags: MESSAGE_FLAG.ephemeral },
      });
      expect(bonds.listOwn).not.toHaveBeenCalled();
      expect(bonds.add).not.toHaveBeenCalled();
      expect(bonds.remove).not.toHaveBeenCalled();
    },
  );

  it('custom_id lạ trên bảng cũ nhận tin riêng, không lỗi', async () => {
    const reply = await send(bondRouter({}), press('bond:cu', ['222']));

    expect(reply.type).toBe(INTERACTION_RESPONSE_TYPE.channelMessageWithSource);
    expect(reply.data.flags).toBe(MESSAGE_FLAG.ephemeral);
  });
});
