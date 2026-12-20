# Phác thảo kiến trúc: Liên đoàn Mèo Mập

Spec: [`docs/specs/federation.md`](../../specs/federation.md). Decisions:
[`docs/decisions/federation.md`](../../decisions/federation.md). Bản phác thảo này là hợp đồng cho các
ticket: ticket nào lệch khỏi nó thì nêu ra, không âm thầm đổi.

## Problem

Cả app ngầm hiểu chỉ có một bang. Feature thêm một chiều mới (bang) cắt ngang mọi module API, bot
Discord, cron và web. Ràng buộc từ code hiện có:

- `JwtAuthGuard` dựng actor mỗi request từ DB (`{ ...payload, ...actors.current(sub) }`); JWT chỉ có
  `sub`, `role`, `type`, và spec giữ nguyên như vậy.
- `can()` / `canRunCommand()` trong `@guild/shared/lib` switch trên `GuildRole` với `assertNever`, nên
  thêm `GUILD_LEADER` là lỗi compile ở mọi switch cho tới khi xử lý.
- Guard chạy trước interceptor, nên một interceptor không thấy 403 do `CapabilityGuard` ném; chỉ
  `AllExceptionsFilter` (global, `main.ts`) thấy.
- Bot không có HTTP request: actor của bot dựng qua `ActorResolver`, không qua guard.
- Test API dùng Prisma giả; cách ly bang được kiểm thêm bằng một suite trên Postgres thật (decision
  2026-12-20).

## Usage (caller's view)

Controller của một module thuộc bang:

```ts
@Get()
list(@CurrentGuild() guildId: GuildId, @Query() query: TacticListQueryDto) {
  return this.tactics.list(guildId, query);
}

@Patch(':id')
@RequireCapability(Capability.TACTICS)
update(@CurrentGuild() guildId: GuildId, @Param('id') id: string, @Body() body: UpdateTacticDto) {
  return this.tactics.update(guildId, id, body); // 404 if the tactic belongs to another Guild
}
```

Service đọc theo id:

```ts
async update(guildId: GuildId, id: string, body: UpdateTacticInput) {
  const tactic = await this.prisma.tactic.findFirst({ where: { id, guildId } });
  if (!tactic) throw new NotFoundException(TACTIC_NOT_FOUND);
  // ...
}
```

Bot, lệnh quản trị:

```ts
const actor = await this.actors.resolve(callerId, option(interaction, 'bang'));
// actor.guildId: the caller's Guild, or the option when the caller is an Admin
await this.reminders.run(actor.guildId, scope);
```

Đăng nhập:

```ts
const membership = resolveMembership({ member, guilds, classRoles, existing, isRescue });
switch (membership.kind) {
  case 'rescue': case 'admin': case 'member': return this.issue(...);
  case 'register': return this.startRegistration(membership);
  case 'refused': return this.redirectWithError(membership.reason);
  default: return assertNever(membership);
}
```

Web, ADMIN đổi bang:

```ts
const switchGuild = useSwitchGuild();
<GuildSwitcher guilds={me.guilds} activeGuildId={me.activeGuildId} onSelect={switchGuild} />
```

## Shape

### Bang đang chọn (API)

```ts
// packages/shared/schemas/guild.schema.ts
export const guildIdSchema = z.string().min(1);          // a Guild row id, e.g. "giang-ho"
export type GuildId = z.infer<typeof guildIdSchema>;
export const GUILD_HEADER = 'x-guild-id';                // web -> API, read for an Admin only

// apps/api/src/common/auth/actor-lookup.ts
export interface CurrentActor extends Grants {
  role: GuildRole;
  memberId: string | null;
  homeGuildId: GuildId | null;                           // null only for a rescue admin
}

// apps/api/src/common/auth/active-guild.ts (pure)
export function resolveActiveGuild(
  actor: Pick<CurrentActor, 'role' | 'homeGuildId'>,
  requested: string | undefined,
  guildIds: readonly GuildId[],
): GuildId;
// Admin + known requested -> requested; Admin without header -> homeGuildId ?? DEFAULT_GUILD_ID;
// any other role -> homeGuildId (header ignored); Admin + unknown requested -> BadRequestException.

// request.user gains `guildId: GuildId`; a param decorator exposes it:
export const CurrentGuild: () => ParameterDecorator;
```

`DEFAULT_GUILD_ID = 'giang-ho'` sống ở một chỗ (cạnh `resolveActiveGuild`), không rải `?? 'giang-ho'`.
Danh sách id bang đọc từ bảng `Guild` qua `GuildsService` (cache trong process; hai dòng, không đổi khi
chạy).

### Bang và cấu hình Discord

```ts
// apps/api/src/modules/guilds/guilds.service.ts - one owner for Guild rows and their Discord config
export class GuildsService {
  ids(): Promise<readonly GuildId[]>;
  list(): Promise<GuildSummary[]>;                                   // id, name, isLinked
  discordConfig(guildId: GuildId): Promise<GuildDiscordConfig>;
  updateDiscordConfig(guildId: GuildId, input: GuildDiscordConfigInput): Promise<GuildDiscordConfig>;
  classRoles(): Promise<ReadonlyMap<string, GuildClass>>;            // Discord role id -> class
  setClassRoles(input: ClassRolesInput): Promise<void>;              // Admin only
  serverRoles(): Promise<DiscordRoleOption[]>;                       // bot token, for the dropdowns
  serverChannels(): Promise<DiscordChannelOption[]>;
}

// packages/shared/schemas/guild.schema.ts
export interface GuildDiscordConfig {
  guildId: GuildId;
  roleId: string | null;                                             // null = not linked to Discord
  channels: Record<BotChannelPurpose, string | null>;
}
```

`BotChannelPurpose` chuyển vào `@guild/shared/enums` (một danh sách, bảy giá trị) vì web cần nó cho
tab "Bang hội"; `BotChannelService.channelFor(guildId, purpose)` ném lỗi nêu tên bang và kênh khi
thiếu. Các mục đích lấy từ env hôm nay (`DISCORD_*_CHANNEL_ID`) chỉ còn đọc qua đây.

### Phân giải thành viên lúc đăng nhập (pure)

```ts
// apps/api/src/modules/auth/membership.ts
export interface MembershipInput {
  member: { roleIds: readonly string[]; nick: string | null } | null; // null: not in the server
  discordName: string;
  guilds: readonly { id: GuildId; discordRoleId: string | null }[];
  classRoles: ReadonlyMap<string, GuildClass>;
  existing: { guildId: GuildId; role: GuildRole } | null;
  isRescue: boolean;
}

export type RefusalReason = 'khong-thuoc-bang' | 'trung-role-bang' | 'khong-o-server';

export type Membership =
  | { kind: 'rescue' }
  | { kind: 'admin'; syncClass: GuildClass | null }
  | { kind: 'member'; guildId: GuildId; moveFrom: GuildId | null; syncClass: GuildClass | null }
  | { kind: 'register'; guildId: GuildId; suggestedName: string; suggestedClass: GuildClass | null }
  | { kind: 'refused'; reason: RefusalReason };

export function resolveMembership(input: MembershipInput): Membership;
```

Mọi luật của spec mục "Đăng nhập" nằm trong hàm này, kể cả "bang chưa nối Discord". `AuthService` chỉ
lấy dữ liệu, gọi hàm, và thực thi kết quả. `RefusalReason` đứng chung `AUTH_ERROR`; web map câu thông
báo trong `login-error.ts`.

### Chuyển bang

```ts
// CharactersService - the one writer of Character.guildId
moveToGuild(memberId: string, to: GuildId, cause: 'SIGN_IN'): Promise<void>;
// one transaction: guildId, role demotion (GUILD_LEADER -> MEMBER, MANAGER loses Grants),
// release from unplayed formation slots of the old Guild, audit entry with before/after.
```

### Role

```ts
// packages/shared/enums/role.enum.ts
export enum GuildRole { ADMIN, GUILD_LEADER, MANAGER, MEMBER }

// packages/shared/lib/permissions.ts - can()/canRunCommand(): GUILD_LEADER -> true.
// The Guild bound is not here: the active Guild already confines a Guild Leader to their own.

// apps/api/src/modules/characters/member-write-policy.ts (pure)
export function memberWriteDenial(
  actorRole: GuildRole,
  target: { role: GuildRole } | null,                // null: creating
  nextRole: GuildRole | undefined,
): string | null;                                    // the Vietnamese refusal, or null when allowed
export const MAX_GUILD_LEADERS = 5;
```

### Nhật ký

```ts
// apps/api/src/modules/audit/audit.service.ts - the only writer of AuditEntry
export class AuditService {
  record(entry: AuditEntryInput): Promise<void>;     // never throws; logs its own failure
  page(guildId: GuildId | null, query: AuditQuery): Promise<Paged<AuditEntryView>>;
  sweep(now: Date): Promise<number>;                 // > 365 days, called by the reminder cron
}

// apps/api/src/common/audit/
@SelfService((req) => targetMemberId)   // route-level: skip when the target is the actor
AuditInterceptor                         // global: POST/PUT/PATCH/DELETE that succeed, high roles
AllExceptionsFilter                      // existing: also records DENIED for a 403 of a signed-in actor
request.auditChange?: MemberChange       // set by the characters controller for before/after
```

Bot ghi qua `AuditService.record` trong `interaction-router.ts` (lệnh quản trị và nút); đăng nhập ghi
lần chuyển bang qua `CharactersService.moveToGuild`.

### Web

```ts
// features/guilds (new): GuildSwitcher, useSwitchGuild, setActiveGuild (server action)
// lib/api-client.ts: attaches GUILD_HEADER from the ACTIVE_GUILD_COOKIE on every call
// /auth/me: + homeGuild, activeGuild, guilds (Admin only)
```

`useSwitchGuild` ghi cookie rồi tải lại trang (`window.location.assign` về đường dẫn hiện tại). Tải lại
xoá cache TanStack Query và mọi store Zustand cùng lúc, nên không có danh sách store cần reset. Đăng
xuất dùng cùng cách.

## Chosen candidate

Đã phác hai hình dạng:

- **A, bang tường minh.** Actor mang `guildId`; mọi controller lấy `@CurrentGuild()`; mọi method
  service thuộc bang nhận `guildId` làm tham số đầu; đọc theo id dùng `findFirst({ id, guildId })`.
- **B, bang ngầm.** Bang đặt vào AsyncLocalStorage; một Prisma client extension tự thêm
  `where: { guildId }` cho model có cột đó, và đổi `findUnique` theo id thành kiểm tra bang.

Chọn **A**. Spec đã chốt "không có Prisma extension", và A khớp luật dự án "defaults are explicit".
Với agent sau này chỉ mở một file, A đúng ở chỗ quan trọng: một method thiếu `guildId` là lỗi compile
ở controller, còn ở B một truy vấn trên model không có cột (`AttendanceRecord`, `FormationSlot`) hoặc
một đường chạy ngoài request (bot, cron) lọt qua mà không ai thấy. Lấy từ B: một chỗ duy nhất quyết
định bang đang chọn (`resolveActiveGuild`), không phải mỗi controller tự đọc header.

## Tradeoffs accepted

- Chấp nhận sửa chữ ký của gần như mọi method service thuộc bang, đổi lấy việc thiếu bang là lỗi
  compile chứ không phải lỗ rò lúc chạy.
- Chấp nhận `findFirst({ id, guildId })` thay cho `findUnique({ id })` ở các chỗ đọc theo id, đổi lấy
  404 tự nhiên cho id của bang khác mà không cần bước so sánh riêng.
- Chấp nhận hai chỗ gọi `AuditService.record` trên HTTP (interceptor cho thành công, filter cho 403) vì
  guard chạy trước interceptor; cả hai chỉ gọi một writer.
- Chấp nhận tải lại cả trang khi đổi bang và khi đăng xuất, đổi lấy việc không có danh sách store phải
  giữ đồng bộ tay. Đổi bang là thao tác hiếm của ADMIN.
- Chấp nhận `GuildId` là chuỗi chứ không phải enum hai giá trị, vì bang là dòng trong DB; một enum sẽ
  là danh sách thứ hai phải đồng bộ tay với bảng `Guild`.

## Alternatives considered

- **B, bang ngầm qua Prisma extension:** interface nhỏ hơn cho service, nhưng giấu luật quan trọng nhất
  của feature trong một lớp mà người đọc service không thấy, và không phủ model con hay đường chạy
  ngoài request. Thua vì độ sâu giả: gọn ở bề mặt nhưng người gọi vẫn phải biết luật bên trong.
- **Bang trong URL (`/[guild]/diem-danh`):** link chia sẻ được rõ bang, nhưng member thường không bao
  giờ chọn bang, mọi route và `ROUTES` phải đổi, và vẫn cần API kiểm tra bang. Thua vì thêm bề mặt mà
  không bớt kiểm tra nào.

## Open questions and risks

- Danh sách kênh của server lấy bằng bot token chưa được kiểm tra trong tài liệu Discord; ticket cấu
  hình phải gọi thử trước. Nếu không lấy được, có chấp nhận ô nhập id tay cho kênh không?

## Next implementation step

Ticket nền tảng: bảng `Guild`, cột `guildId` trên `Character`, `homeGuildId` trong `CurrentActor`,
`resolveActiveGuild` cùng test, và `@CurrentGuild()`.
