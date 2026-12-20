import { Logger } from '@nestjs/common';

import { AdminAlertService } from '../admin-alert.service';

/**
 * The service over a stubbed channel table and Discord client.
 * @param channelId - What the "Cảnh báo admin" purpose points at, null when unset
 * @returns The service and the Discord stub
 */
function build(channelId: string | null = '999') {
  const postMessage = jest.fn().mockResolvedValue(undefined);
  const find = jest
    .fn()
    .mockResolvedValue({ channelId, guildName: 'Mèo Mập Lon Ton' });
  const service = new AdminAlertService(
    { find } as never,
    { postMessage } as never,
  );

  return { service, postMessage, find };
}

describe('AdminAlertService.post', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('đăng tin đã dựng vào kênh admin của đúng bang', async () => {
    const { service, postMessage, find } = build();

    await service.post('lon-ton', () => ({ content: 'cảnh báo' }));

    expect(find).toHaveBeenCalledWith('lon-ton', 'ADMIN_ALERT');
    expect(postMessage).toHaveBeenCalledWith('999', { content: 'cảnh báo' });
  });

  it('không có gì để báo thì không đăng', async () => {
    const { service, postMessage } = build();

    await service.post('lon-ton', () => null);

    expect(postMessage).not.toHaveBeenCalled();
  });

  it('dựng tin bị lỗi thì chỉ ghi log, không ném', async () => {
    const { service, postMessage } = build();

    await expect(
      service.post('lon-ton', () => {
        throw new Error('custom_id quá dài');
      }),
    ).resolves.toBeUndefined();
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('bang chưa chọn kênh thì không đăng, log nêu tên bang và tên kênh', async () => {
    const { service, postMessage } = build(null);
    const warn = jest.spyOn(Logger.prototype, 'warn');

    await service.post('lon-ton', () => ({ content: 'cảnh báo' }));

    expect(postMessage).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        'Mèo Mập Lon Ton chưa chọn kênh "Cảnh báo admin"',
      ),
    );
  });
});
