import { validateEnv } from '../env.validation';

/** Minimal set of environment variables for validateEnv to pass. */
const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/guild',
  AUTH_SECRET: 'x'.repeat(32),
  DISCORD_CLIENT_ID: '1234567890',
  DISCORD_CLIENT_SECRET: 'secret',
  DISCORD_REDIRECT_URI: 'http://localhost:3001/api/auth/discord/callback',
  DISCORD_PUBLIC_KEY: 'a'.repeat(64),
  DISCORD_GUILD_ID: '999888777666555444',
  DISCORD_BOT_TOKEN: 'bot-token-value',
  CRON_SECRET: 'c'.repeat(32),
};

describe('validateEnv', () => {
  it('nhận cấu hình Discord hợp lệ và mặc định DISCORD_ADMIN_IDS rỗng', () => {
    const env = validateEnv(base);

    expect(env.DISCORD_CLIENT_ID).toBe('1234567890');
    expect(env.DISCORD_ADMIN_IDS).toBe('');
  });

  it('chết ngay khi thiếu DISCORD_CLIENT_SECRET', () => {
    const withoutSecret: Partial<typeof base> = { ...base };
    delete withoutSecret.DISCORD_CLIENT_SECRET;

    expect(() => validateEnv(withoutSecret)).toThrow(
      /Biến môi trường không hợp lệ/,
    );
  });

  it('chết khi DISCORD_PUBLIC_KEY không phải 64 ký tự hex', () => {
    expect(() =>
      validateEnv({ ...base, DISCORD_PUBLIC_KEY: 'khoá-sai' }),
    ).toThrow(/Biến môi trường không hợp lệ/);
  });

  it('chết khi thiếu hẳn DISCORD_PUBLIC_KEY', () => {
    const withoutKey: Partial<typeof base> = { ...base };
    delete withoutKey.DISCORD_PUBLIC_KEY;

    expect(() => validateEnv(withoutKey)).toThrow(
      /Biến môi trường không hợp lệ/,
    );
  });

  // The settings tab lists this server's roles and channels, and sign-in reads membership in it.
  it('chết khi thiếu DISCORD_GUILD_ID', () => {
    const withoutServer: Partial<typeof base> = { ...base };
    delete withoutServer.DISCORD_GUILD_ID;

    expect(() => validateEnv(withoutServer)).toThrow(/DISCORD_GUILD_ID/);
  });

  it('chết khi DISCORD_GUILD_ID không phải id server Discord', () => {
    expect(() =>
      validateEnv({ ...base, DISCORD_GUILD_ID: 'giang-ho' }),
    ).toThrow(/DISCORD_GUILD_ID phải là id server Discord/);
  });

  // The role and the channels moved to the "Bang hội" settings tab: a leftover value in an old env
  // file must not stop the boot.
  it('bỏ qua biến role và kênh cũ còn sót trong env', () => {
    expect(() =>
      validateEnv({
        ...base,
        DISCORD_GUILD_ROLE_ID: '1',
        DISCORD_BAO_BAN_CHANNEL_ID: '2',
      }),
    ).not.toThrow();
  });

  // The bot token used to be read only by `discord:register`, outside the app. It became a runtime
  // requirement when the bot started posting the reminder by itself.
  it('chết khi thiếu DISCORD_BOT_TOKEN', () => {
    const withoutToken: Partial<typeof base> = { ...base };
    delete withoutToken.DISCORD_BOT_TOKEN;

    expect(() => validateEnv(withoutToken)).toThrow(
      /Biến môi trường không hợp lệ/,
    );
  });

  it('chết khi thiếu CRON_SECRET', () => {
    const withoutCronSecret: Partial<typeof base> = { ...base };
    delete withoutCronSecret.CRON_SECRET;

    expect(() => validateEnv(withoutCronSecret)).toThrow(
      /Biến môi trường không hợp lệ/,
    );
  });

  it('chết khi CRON_SECRET ngắn hơn 32 ký tự', () => {
    expect(() => validateEnv({ ...base, CRON_SECRET: 'ngan' })).toThrow(
      /Biến môi trường không hợp lệ/,
    );
  });
});
