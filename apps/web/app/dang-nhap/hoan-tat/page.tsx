import type { Metadata } from "next";

import { BannerImage } from "@/components/shared/banner-image";
import { ErrorNotice } from "@/components/shared/error-notice";
import { GuildSeal } from "@/components/shared/guild-seal";
import { OrnamentDivider } from "@/components/shared/ornament-divider";
import { Card, CardContent } from "@/components/ui/card";
import { DiscordLoginButton, RegistrationForm } from "@/features/auth";
import { fetchPendingRegistration } from "@/features/auth/server";
import { LOGIN_BACKDROP } from "@/lib/page-banners";

export const metadata: Metadata = {
  title: "Hoàn tất hồ sơ - Liên đoàn Mèo Mập",
  description: "Xác nhận tên ingame để vào bang",
};

/**
 * Route "/dang-nhap/hoan-tat" - the "Hoàn tất hồ sơ" step every first sign-in goes through. The API
 * parked the player's Discord profile under `?token=`; here they confirm the in-game name and class
 * before a member row exists. A used or expired token (15 minutes) offers the sign-in again.
 * @param props.searchParams - `token` (pending registration) and `redirect` (intended page)
 * @returns The registration page
 */
export default async function RegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; redirect?: string }>;
}) {
  const { token, redirect: target } = await searchParams;

  const pending = token ? await fetchPendingRegistration(token) : null;

  return (
    <>
      <div
        aria-hidden
        className="fixed inset-0 -z-10"
        style={{ backgroundColor: LOGIN_BACKDROP.tint }}
      >
        <BannerImage
          src={LOGIN_BACKDROP.src}
          objectPosition={LOGIN_BACKDROP.objectPosition}
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-linear-to-b from-background/10 via-background/25 to-background/70" />
      </div>

      <Card className="mx-auto mt-[10vh] w-full max-w-md bg-card/90 shadow-[inset_0_1px_0_var(--card-highlight),var(--glow-gold)] backdrop-blur-md">
        <CardContent className="flex flex-col items-center gap-5 px-8 pt-0 pb-10 text-center">
          <div className="-mt-9 -rotate-6 rounded-lg bg-card p-1 shadow-md">
            <GuildSeal size="lg" />
          </div>
          {pending?.ok ? (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="font-heading text-3xl font-semibold tracking-tight">
                  Hoàn tất hồ sơ
                </h1>
                <p className="text-sm text-muted-foreground">
                  Bạn đang vào {pending.data.guild.name}
                </p>
              </div>
              <OrnamentDivider tone="gold" align="center" className="w-40" />
              <RegistrationForm
                token={token ?? ""}
                redirect={target}
                suggestedName={pending.data.suggestedName}
                suggestedClass={pending.data.suggestedClass}
              />
            </>
          ) : (
            <>
              <h1 className="font-heading text-3xl font-semibold tracking-tight">
                Hoàn tất hồ sơ
              </h1>
              <ErrorNotice
                message={
                  pending?.message ??
                  "Thiếu mã đăng ký, vui lòng đăng nhập lại."
                }
              />
              <DiscordLoginButton redirect={target} />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
