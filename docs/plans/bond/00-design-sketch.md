# Phác thảo thiết kế: Bond

Spec: [`docs/specs/bond.md`](../../specs/bond.md) · Nhật ký quyết định: `docs/decisions/bond.md`

## Nơi gọi

```ts
// API: controller và bot dùng chung một service, danh tính luôn lấy từ actor
await bonds.listOwn(actor);                    // OwnBond[]
await bonds.add(actor, [characterId]);         // web: một người; Discord: tối đa 25
await bonds.remove(actor, [characterId]);
await bonds.listPairs(guildId);                // BondPair[], cho màn xếp đội hình

// Web: trang điểm danh truyền danh sách thành viên nó đã có
<BondButton characters={characters} ownCharacterId={ownId} />

// Web: màn xếp đội hình dựng một chỉ mục từ các cặp và đội hình đang hiện
const bonds = buildBondIndex(pairs, assignment);
bonds.partnersOf(id); bonds.activePartnersOf(id); bonds.lanesOf(slotId);
```

## Kiểu và chữ ký

```ts
// packages/shared
type OwnBond = { characterId: string; name: string; guildClass: GuildClass };
type BondPair = { characterIds: [string, string] };

// API, module `bonds`, phụ thuộc duy nhất vào `characters`
class BondsService {
  listOwn(actor: RequestActor): Promise<OwnBond[]>;
  /** Tất cả hoặc không: 400 khi có chính mình, 404 khi có người ngoài Guild của actor. */
  add(actor: RequestActor, characterIds: string[]): Promise<OwnBond[]>;
  remove(actor: RequestActor, characterIds: string[]): Promise<OwnBond[]>;
  listPairs(guildId: GuildId): Promise<BondPair[]>;
}
```

| Route | Quyền | Trả về |
|---|---|---|
| `GET /bonds/me` | đăng nhập | `OwnBond[]` |
| `PUT /bonds/me/:characterId` | đăng nhập, tự phục vụ | `OwnBond[]` |
| `DELETE /bonds/me/:characterId` | đăng nhập, tự phục vụ | `OwnBond[]` |
| `GET /bonds` | `TEAM_BUILDER`, Guild đang mở | `BondPair[]` |

```prisma
/// CHECK (characterAId < characterBId), viết tay trong migration.
model Bond {
  characterAId String   // onDelete: Cascade
  characterBId String   // onDelete: Cascade
  createdAt    DateTime @default(now())
  @@id([characterAId, characterBId])
  @@index([characterBId])
}
```

Thứ tự hai id phải so bằng cùng một phép ở JavaScript và Postgres. `CHECK` dùng `COLLATE "C"` để so theo byte,
khớp với phép `<` của JavaScript trên id chỉ gồm ASCII.

## Lý do

- **Một dòng cho mỗi cặp**, thay vì hai dòng ngược chiều. Hai dòng làm câu đọc ngắn hơn, nhưng khi một lần ghi
  chỉ thành công một nửa thì A thấy B mà B không thấy A. Một dòng thì không thể lệch. Đổi lại, câu đọc phải tìm ở cả hai cột.
- **Service nhận id nhân vật, không nhận Discord ID.** Bot tự đổi Discord ID sang nhân vật và phân loại người
  không hợp lệ, vì chỉ bot cần câu báo lỗi theo từng người. Service vẫn kiểm lại luật.
- **Không có `replaceAll`.** Ghi đè từ một bảng cũ sẽ xóa cặp mà người kia vừa khai.
- **Chỉ mục trên web là hàm thuần** nhận cặp và đội hình, nên dây trong đội, icon và tooltip đọc cùng một nguồn
  và kiểm được mà không cần render.
- **Dấu hiệu Bond đi qua context**, mặc định là tắt. Ảnh gửi Discord không bọc context nên không bao giờ có dấu hiệu.
- Web có `features/bonds` riêng vì cả trang điểm danh lẫn màn xếp đội hình đều dùng. Ô tìm thành viên của
  trang điểm danh chuyển sang thư mục component dùng chung.
