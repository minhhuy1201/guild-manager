# Kiến trúc quyền xem POV (sketch)

Spec: [`docs/specs/pov-view-grant.md`](../../specs/pov-view-grant.md) (approved 2026-12-17). Decisions after
approval: [`docs/decisions/pov-view-grant.md`](../../decisions/pov-view-grant.md).

Sketch này là hợp đồng cho các ticket trong thư mục này. Ticket nào đi lệch sketch thì phải báo lệch,
không được tự hấp thụ.

## 1. Cách gọi (viết trước, type suy ra từ đây)

```ts
// API: mọi quyết định POV trong PovService đi qua một helper
if (!can(member, Capability.POV)) throw new ForbiddenException(POV_NOT_GRANTED);   // listDays, listDay, setHidden

// API: mở POV
const result = await povs.open(member, povId);
// - POV của người khác, người gọi không có POV  -> { status: "NO_ACCESS" }, không ghi POV view
// - POV của chính mình                          -> như cũ (OK nếu đang hiện, còn lại HIDDEN/DELETED/REPLACED)
// - người gọi có POV                            -> OK ở mọi trạng thái, ghi POV view

// API: danh sách trận cho hộp thoại nộp trên web
@Get('matches') matches(): Promise<PovMatchChoice[]> { return this.povs.recentMatches(''); }

// Web: tab và nút ẩn
const { data: actor } = useSession();
const seesAll = actor ? can(actor, Capability.POV) : false;

// Web: trang của một ngày (server component), cùng mẫu với /xep-team
if (!session || !can(session, Capability.POV)) redirect(ROUTES.pov);

// Web: hộp thoại nộp ở tab "Của tôi"
<PovSubmitDialog open={open} onOpenChange={setOpen} />   // tự tải danh sách trận, chọn một, dán link

// Discord: nút Insight trên tin cũ
if (decodePovInsightId(customId)) return ephemeralText(INSIGHT_REMOVED);   // "Insight đã bỏ."
```

## 2. Module map

| Nơi | Đổi gì |
|---|---|
| `packages/shared/enums/capability.enum.ts` | Thêm `POV`, nhãn "POV" |
| `apps/api/prisma/schema.prisma` + migration | Thêm `POV` vào enum `Capability` (chỉ thêm giá trị) |
| `packages/shared/schemas/pov.schema.ts` | Thêm `NO_ACCESS` vào `povOpenResultSchema`; thêm `povMatchChoiceSchema`; xoá schema Insight |
| `apps/api/src/common/decorators/current-member.decorator.ts` | `CurrentMember` mang `capabilities` từ `RequestActor` |
| `apps/api/src/modules/pov/pov.service.ts` | `isAdmin` thay bằng `can(member, Capability.POV)`; listDays/listDay chặn; open trả `NO_ACCESS`; xoá `insight` |
| `apps/api/src/modules/pov/pov.controller.ts` | Thêm `GET /povs/matches`; xoá `GET :id/insight` |
| `apps/api/src/modules/discord-bot/` | Tin POV bỏ nút Insight; router trả `INSIGHT_REMOVED`; xoá `pov-insight-reply.ts` và `encodePovInsightId` |
| `apps/web/app/pov/tran/[sessionId]/page.tsx` | Chặn bằng `can(..., Capability.POV)`, chuyển về `/pov` |
| `apps/web/features/pov/` | Tab "Tất cả" theo Capability; nút "Nộp POV" ở "Của tôi"; hộp thoại chọn trận; khối `NO_ACCESS`; nút ẩn theo Capability; bỏ nút Insight ở trang ngày và trang POV |

## 3. Type

```ts
// packages/shared/enums/capability.enum.ts
export enum Capability {
  // ...giá trị cũ
  /** `/pov`: every battle day and every POV in any state, hiding and showing again */
  POV = "POV",
}

// packages/shared/schemas/pov.schema.ts
export const povOpenResultSchema = z.discriminatedUnion("status", [
  /* OK, HIDDEN, DELETED, REPLACED như cũ */
  /** Someone else's POV and the caller lacks the POV Capability; nothing about the POV is said. */
  z.object({ status: z.literal("NO_ACCESS") }),
]);
// PovClosedStatus tự có thêm "NO_ACCESS": CLOSED_VIEW trên web là Record nên thiếu entry là lỗi compile.

export const povMatchChoiceSchema = z.object({
  sessionId: z.string(),
  matchIndex: z.number().int(),
  /** "GW 13/12 · trận 2", built by the API */
  label: z.string(),
});
export type PovMatchChoice = z.infer<typeof povMatchChoiceSchema>;
// PovService dùng type này, bỏ interface PovMatchChoice riêng của nó.

// Xoá: povInsightLineSchema, povInsightSchema, PovInsightLine, PovInsight.

// apps/api/src/common/decorators/current-member.decorator.ts
export interface CurrentMember {
  memberId: string;
  role: GuildRole;
  /** Read on this very request, so a revoked Grant stops at the next request */
  capabilities: readonly Capability[];
}
// Khớp cấu trúc với `Actor` của shared, nên gọi thẳng `can(member, ...)`.
```

Hằng chữ mới ở API: `POV_NOT_GRANTED = 'Bạn chưa được cấp quyền xem POV.'`, `INSIGHT_REMOVED = 'Insight đã bỏ.'`.

Web, khối `NO_ACCESS` trong `CLOSED_VIEW`: icon khoá, chữ "Bạn chưa được cấp quyền xem POV.", nút về
`/pov?view=mine`.

## 4. Lý do

**Đã chọn:** mở POV khi thiếu quyền trả `{ status: "NO_ACCESS" }` trong union có sẵn; listDays, listDay
và setHidden ném `403` ngay trong service.

**Phương án khác đã cân nhắc:**
- *Mở POV khi thiếu quyền ném `403`.* Web phải đọc mã lỗi HTTP để vẽ khối riêng, tách khỏi đường các
  trạng thái đã có. Bị loại: union có sẵn đã là chỗ "mở mà không có link", thêm một nhánh thì `assertNever`
  và `Record` buộc mọi nơi xử lý nó.
- *Chặn listDays và listDay bằng `@RequireCapability` ở controller.* Gọn một dòng, nhưng luật "ai thấy gì"
  của POV sẽ nằm ở hai nơi và seam test service không thấy nó. Bị loại: `PovService` đã giữ mọi luật POV
  (doc của class nói vậy), nên chặn cũng nằm ở đó.

**Đổi lại:** `CurrentMember` phải mang `capabilities`, nên test dựng `CurrentMember` bằng tay phải thêm
trường này.

**Không làm:** không thêm guard mới, không đổi luật nộp POV, không động tới bảng POV view.
