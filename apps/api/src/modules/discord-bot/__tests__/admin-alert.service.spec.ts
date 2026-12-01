import { Logger } from '@nestjs/common';

import { AdminAlertService } from '../admin-alert.service';

/**
 * The service over a stubbed channel table and Discord client.
 * @param channelId - What the "Cảnh báo admin" purpose points at, null when unset
 * @returns The service and the Discord stub
 */
function build(channelId: string | null = '999') {
  const postMessage = jest.fn().mockResolvedValue(undefined);
  const service = new AdminAlertService(
    { get: jest.fn().mockResolvedValue(channelId) } as never,
    { postMessage } as never,
  );

  return { service, postMessage };
}

describe('AdminAlertService.post', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('đăng tin đã dựng vào kênh admin', async () => {
    const { service, postMessage } = build();

    await service.post(() => ({ content: 'cảnh báo' }));

    expect(postMessage).toHaveBeenCalledWith('999', { content: 'cảnh báo' });
  });

  it('không có gì để báo thì không đăng', async () => {
    const { service, postMessage } = build();

    await service.post(() => null);

    expect(postMessage).not.toHaveBeenCalled();
  });

  it('dựng tin bị lỗi thì chỉ ghi log, không ném', async () => {
    const { service, postMessage } = build();

    await expect(
      service.post(() => {
        throw new Error('custom_id quá dài');
      }),
    ).resolves.toBeUndefined();
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('chưa cấu hình kênh thì không đăng', async () => {
    const { service, postMessage } = build(null);

    await service.post(() => ({ content: 'cảnh báo' }));

    expect(postMessage).not.toHaveBeenCalled();
  });
});
