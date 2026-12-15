# Kiến trúc POV (sketch)

Spec: [`docs/specs/pov.md`](../../specs/pov.md) (approved 2026-12-15). Decisions after approval:
[`docs/decisions/pov.md`](../../decisions/pov.md).

Sketch này là hợp đồng cho các ticket trong thư mục này. Ticket nào đi lệch sketch thì phải báo lệch,
không được tự hấp thụ.

## 1. Cách gọi (viết trước, type suy ra từ đây)

```ts
// Discord: /pov execute (discord-bot/commands/pov.command.ts)
const outcome = await deps.povAnnouncer.submitAndPost(caller, {
  sessionId, matchIndex, url,                 // decoded from `tran` + `link`
});
return ephemeralText(submitReplyText(outcome));  // "Đã nộp" or "Đã nộp, nhưng chưa đăng được tin: ..."

// Discord: autocomplete for `tran`
const choices = await deps.povs.recentMatches(typedText);   // ≤ 25, newest first
return autocompleteResult(choices.map(toChoice));

// Discord: Insight button
const insight = await deps.povs.insight(member, decodePovInsightId(customId));
return ephemeralText(insightText(insight));      // throws PovForbidden for others

// Web: POST /povs (discord-bot PovSubmitController, same path as /pov)
@Post() submit(@CurrentMember() m, @Body() body: PovSubmitDto) {
  return this.announcer.submitAndPost(m, body);
}

// Web: open one POV (pov module controller)
@Post(':id/open') open(@CurrentMember() m, @Param('id') id: string) {
  return this.povs.open(m, id);                  // logs a PovView when the link is returned
}
```

## 2. Bản đồ module

| Nơi | Thêm gì | Ghi chú |
|---|---|---|
| `packages/shared/enums` | `PovRemovalReason` (`REPLACED`, `DELETED`) | khớp enum Prisma |
| `packages/shared/schemas` | `pov.schema.ts`: submit, day list, day detail, mine, open result, insight | một nguồn cho API và web |
| `packages/shared/lib` | `youtubeEmbedUrl(url): string \| null` | hàm thuần, test riêng |
| `apps/api/prisma` | `Pov`, `PovView`, enum, unique index một phần viết tay | migration |
| `common/auth` | `CurrentActor.memberId: string \| null`; `MemberGuard`; `@CurrentMember()` | `ActorLookupService` đã đọc row `Character`, chỉ trả thêm id |
| `modules/team-builder` (public) | `TeamBuilderService.teamOf(sessionId, matchIndex, characterId)` | dùng `parseSlotId`, tên team theo `TeamName` hoặc `numberedTeamLabel` |
| `modules/pov` (mới) | `PovService`, `PovController` | sở hữu mọi luật POV, không gọi Discord |
| `modules/discord-bot` | `PovAnnouncerService`, `PovSubmitController`, `pov.command.ts`, `pov-message.ts`, `pov-insight-reply.ts`, custom id Insight, autocomplete trong schema và router, purpose `POV` | theo tiền lệ `CatRaceAnnounceController` |
| `apps/web/features/pov` (mới) | `api/`, `hooks/`, `components/`, `lib/`, `index.ts` | route `/pov`, `/pov/tran/[sessionId]`, `/pov/[id]` |

## 3. Type sketch

```ts
// packages/shared/schemas/pov.schema.ts
export const povSubmitSchema = z.object({
  sessionId: z.string().min(1),
  matchIndex: z.number().int().min(1).max(2),        // ≤ matchCount checked in the service
  url: z.url({ protocol: /^https?$/ }),
});
export type PovSubmit = z.infer<typeof povSubmitSchema>;

export type PovLabel = 'VISIBLE' | 'HIDDEN' | 'REPLACED' | 'DELETED';

export interface PovRow {                             // never carries the url
  id: string;
  sessionId: string;
  matchIndex: number;
  submitterName: string;
  guildClass: GuildClass;
  teamName: string | null;                            // null = "Ngoài đội hình"
  submittedAt: string;
  label: PovLabel;
  isMine: boolean;
}

export interface PovDaySummary { sessionId: string; dateTime: string; isGuildWar: boolean; opponent: string | null; povCount: number }
export interface PovDayDetail  { day: PovDaySummary; matchCount: number; matches: { matchIndex: number; povs: PovRow[] }[] }

export type PovOpenResult =
  | { status: 'OK'; pov: PovRow; url: string; embedUrl: string | null }
  | { status: 'HIDDEN' }
  | { status: 'DELETED' }
  | { status: 'REPLACED'; currentPovId: string | null };

export interface PovInsightLine { viewerName: string; views: number; lastViewedAt: string }
export interface PovInsight { povId: string; lines: PovInsightLine[] }   // newest lastViewedAt first

export type PovSubmitOutcome =
  | { posted: true; pov: PovRow }
  | { posted: false; pov: PovRow; reason: 'NO_CHANNEL' | 'DISCORD_FAILED' };
```

```ts
// apps/api/src/common/auth
export interface CurrentMember { memberId: string; role: GuildRole }  // what @CurrentMember() returns
// MemberGuard: runs after JwtAuthGuard; 403 when request.user.memberId is null.

// apps/api/src/modules/team-builder (public)
teamOf(sessionId: string, matchIndex: number, characterId: string):
  Promise<{ teamNumber: number; teamName: string } | null>;

// apps/api/src/modules/pov/pov.service.ts
export class PovService {
  submit(member: CurrentMember, input: PovSubmit): Promise<PovRow>;          // replace + create in one transaction
  recentMatches(query: string): Promise<PovMatchChoice[]>;                   // ≤ 25, started, last 2 weeks
  listDays(member: CurrentMember): Promise<PovDaySummary[]>;
  listDay(member: CurrentMember, sessionId: string): Promise<PovDayDetail>;
  listMine(member: CurrentMember): Promise<PovRow[]>;
  open(member: CurrentMember, povId: string): Promise<PovOpenResult>;
  insight(member: CurrentMember, povId: string): Promise<PovInsight>;        // ForbiddenException unless submitter or ADMIN
  remove(member: CurrentMember, povId: string): Promise<void>;               // submitter only
  setHidden(member: CurrentMember, povId: string, hidden: boolean): Promise<PovRow>; // ADMIN only
}
export interface PovMatchChoice { sessionId: string; matchIndex: number; label: string } // "GW 13/12 · trận 2"

// apps/api/src/modules/discord-bot/pov-announcer.service.ts
export class PovAnnouncerService {
  submitAndPost(member: CurrentMember, input: PovSubmit): Promise<PovSubmitOutcome>;
}

// discord-bot/commands/command.types.ts
export interface SlashCommand<Result extends CommandResult = CommandReply> {
  definition: SlashCommandDefinition;                // option gains `autocomplete?: boolean`
  execute(...): Promise<Result>;
  autocomplete?(interaction: AutocompleteInteraction, deps: CommandDeps): Promise<AutocompleteReply>;
}
// CommandDeps gains: povs: PovService; povAnnouncer: PovAnnouncerService

// discord-bot/custom-id.ts
encodePovInsightId(povId: string): string;           // "pov:insight:<id>"
decodePovInsightId(customId: string): string | null;
```

## 4. Lý do chọn

**Chọn:** module `pov` sở hữu mọi luật và không biết gì về Discord. `discord-bot` ghép phần nộp với
phần đăng tin trong `PovAnnouncerService`. Endpoint web `POST /povs` nằm trong `discord-bot`, giống
`POST /cat-races/:id/announce`. Discord và web cùng đi qua một hàm `submitAndPost`.

**Phương án đã bỏ:** `PovService.submit` tự đăng tin qua một port trừu tượng (`PovPublisher`) do
`discord-bot` cung cấp. Cách này cho module `pov` một bề mặt gọn hơn. Nhưng nó tạo vòng phụ thuộc giữa
hai Nest module (`discord-bot` import `pov`, còn `pov` cần provider của `discord-bot`), và đi ngược
tiền lệ cat race với formation announce. Ai mở `pov.service.ts` và chép theo mẫu gần nhất sẽ đi lạc.

**Cái giá:** endpoint `POST /povs` và các endpoint còn lại nằm ở hai controller khác nhau, dù cùng
prefix `/povs`. Swagger vẫn gom chúng chung một tag.

**Người gọi phải là thành viên:** `CurrentActor` có thêm `memberId`. Hàm `ActorLookupService.resolve`
đã đọc row `Character`, nên không tốn thêm query. `MemberGuard` chặn người đã rời guild, và chặn cả
rescue admin không có row `Character`. Rescue admin không cần nộp hay xem POV.

**Danh sách không trả link:** chỉ `open` trả link. Nhờ đó mọi lần lấy link trong app đều đi qua chỗ
ghi `PovView`, và log không bị lủng.

**Nhãn trận "GW 13/12":** `recentMatches` và `pov-message.ts` dùng cùng một hàm format ngày đánh. Nếu
đã có hàm format nhãn trận dùng chung (§5 của `architecture.md`: nhãn suy ra từ `dateTime`) thì dùng
lại hàm đó. Không viết hàm thứ hai.
