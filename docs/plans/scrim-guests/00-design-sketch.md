# Phác thảo thiết kế: Khách trong đội hình scrim

Spec: [`docs/specs/scrim-guests.md`](../../specs/scrim-guests.md) (approved). Quyết định sau khi duyệt:
`docs/decisions/scrim-guests.md`. Bản phác này là hợp đồng cho các ticket; lệch khỏi nó thì ghi vào
nhật ký quyết định.

## 1. Cách gọi (usage)

```ts
// packages/shared - one codec, every side switches on the tag
import { occupantOf, guestOccupantId } from "@guild/shared/lib";

const occupant = occupantOf(match.slots["team-1-pos-1"]);
switch (occupant.kind) {
  case "member": return members.get(occupant.characterId);
  case "guest": return guests.get(occupant.guestId);
  default: return assertNever(occupant);
}

// web - a Guest joins the pool as one more candidate whose id is its occupant id
const guestCandidates = guests.map((guest) => ({
  id: guestOccupantId(guest.id), // "guest:<id>"
  name: guest.name,
  guildClass: guest.guildClass,
  isGuest: true,
}));

// web - a scrim day's eligible ids = present members + every Guest; a Guild War day = present only
const eligibleIds = session.isGuildWar ? presentIds : union(presentIds, guestIds);
copyMatch(match, eligibleIds, slots); // unchanged: Guests drop into droppedCount on a Guild War
```

## 2. Module và kiểu

### packages/shared

```ts
// lib/occupant.ts
export const GUEST_OCCUPANT_PREFIX = "guest:";
export type Occupant =
  | { kind: "member"; characterId: string }
  | { kind: "guest"; guestId: string };
export function guestOccupantId(guestId: string): string;
export function occupantOf(occupantId: string): Occupant; // throws on "guest:" with an empty id

// schemas/guest.schema.ts
export const GUEST_NAME_MAX_LENGTH = 50; // same limit as a member's name
export const GUESTS_PER_GUILD_MAX = 50;
export const guestSchema = z.object({ id: z.string(), name: z.string(), guildClass: z.enum(GuildClass) });
export const createGuestSchema = z.object({
  name: z.string().trim().min(1).max(GUEST_NAME_MAX_LENGTH),
  guildClass: z.enum(GuildClass),
});
export const updateGuestSchema = createGuestSchema.partial(); // refine: at least one key
export type Guest = z.infer<typeof guestSchema>;
```

`assignmentSchema` và `matchFormationSchema` giữ nguyên kiểu; chỉ đổi mô tả: giá trị là occupant id.

### apps/api

```prisma
model Guest {
  id         String     @id @default(cuid())
  guildId    String
  guild      Guild      @relation(fields: [guildId], references: [id], onDelete: Restrict)
  name       String     @db.VarChar(50)
  /// trim + lower-case of `name`; the unique key that makes duplicates case-insensitive
  nameKey    String     @db.VarChar(50)
  guildClass GuildClass
  createdAt  DateTime   @default(now())
  updatedAt  DateTime   @updatedAt
  formationSlots FormationSlot[]
  @@unique([guildId, nameKey])
}
// FormationSlot: + guestId String?, guest Guest? @relation(onDelete: SetNull), @@index([guestId])
// migration: hand-added CHECK (NOT ("characterId" IS NOT NULL AND "guestId" IS NOT NULL))
```

```ts
// team-builder/formation-grid.ts - SlotRow gains guestId; encode/decode go through occupantOf
export interface SlotRow { slotId: string; characterId: string | null; guestId: string | null; note: string | null }

// team-builder/guests.service.ts (new, inside the team-builder module)
class GuestsService {
  list(guildId: GuildId): Promise<Guest[]>;                      // by name
  create(guildId: GuildId, input: CreateGuestInput): Promise<Guest>;   // 409 duplicate / 409 cap
  update(guildId: GuildId, id: string, input: UpdateGuestInput): Promise<Guest>; // 404, 409
  remove(guildId: GuildId, id: string): Promise<void>;           // deletes note-less slots, then the Guest
  listIds(tx: Prisma.TransactionClient, guildId: GuildId): Promise<Set<string>>;
}

// team-builder/guests.controller.ts - same guards as team-builder.controller (TEAM_BUILDER)
// GET /team-builder/guests, POST /team-builder/guests,
// PATCH /team-builder/guests/:id, DELETE /team-builder/guests/:id (204)

// TeamBuilderService.saveFormation: Guild War + any guest occupant -> 400 GUESTS_IN_GUILD_WAR;
// otherwise keep a slot only when its occupant is a known member OR a known guest of the Guild.
```

`team-notice-plan.placementsOf`: bỏ occupant `guest` trước khi tra roster.

### apps/web (features/team-builder)

```ts
// api/team-builder-api.ts + hooks/use-guests.ts, use-guest-mutations.ts (TanStack Query, invalidate guests + formations)
// lib/pool.ts: PoolCandidate gains isGuest: boolean
// lib/guest-candidates.ts: toGuestCandidates(guests: Guest[]): PoolCandidate[]
// hooks/use-formation-pool.ts:
//   candidates = present members + (scrim ? guest candidates : [])
//   eligibleIds = ids of candidates  -> drives pool, classCounts, absentIds, prefill, copy
//   occupantsById: Map<string, PoolCandidate> replaces charactersById for rendering
// components/member-card.tsx: takes PoolCandidate, shows the "Khách" badge when isGuest
// components/guest-section.tsx + guest-form-dialog.tsx: add / edit / delete, hidden on a Guild War
```

## 3. Lý do (rationale)

**Chọn:** Khách là occupant id có tiền tố `guest:` trên wire, và là thêm một `PoolCandidate` trên web.

**Phương án thứ hai, đã bỏ:** một map `guests: slotId -> guestId` riêng cạnh `slots`. Kiểu sạch hơn,
nhưng `assign`, `applyDrop`, `removeCharacters`, undo, diff, copy, prefill và dnd đều phải xử lý hai
map, và luật "một ô một người" phải giữ bằng tay ở mọi hàm.

**Vì sao chọn:** mọi logic đội hình trên web đã coi id là chuỗi mờ, nên chỉ có chỗ dựng pool và chỗ
render cần biết Khách. Luật "ngày bang chiến không có Khách" trên web rơi ra từ `eligibleIds`: copy và
prefill đã bỏ id không đủ điều kiện, nên không thêm nhánh nào. Server giữ luật bằng `occupantOf` ở
một nơi (formation-grid) cộng check constraint.

**Đánh đổi:** id là chuỗi có quy ước. Ai đọc `slots` mà không qua `occupantOf` sẽ nhầm Khách là
Member; `placementsOf` và `teamOf` là hai chỗ như vậy. `teamOf` chỉ nhận characterId từ người đăng
nhập nên an toàn; `placementsOf` sửa trong ticket API.
