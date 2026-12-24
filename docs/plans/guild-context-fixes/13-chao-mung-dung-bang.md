# 13: `/chao-mung` dùng kênh theo bang của người được chào

Spec: [`docs/specs/federation.md`](../../specs/federation.md) · Decisions: [`docs/decisions/guild-context-fixes.md`](../../decisions/guild-context-fixes.md), [`docs/decisions/federation.md`](../../decisions/federation.md)

**What to build:** Admin chạy `/chao-mung` không chọn `bang` cho một người đã có hồ sơ ở Lon Ton thì lời chào ghi các kênh của Giang Hồ, vì lệnh dùng bang của người chạy lệnh. Sau ticket này, thứ tự chọn bang là: `bang` được chọn rõ, rồi bang trong hồ sơ của người được chào, rồi bang của người chạy lệnh (thường gặp nhất, vì người mới chưa có hồ sơ).

**Blocked by:** None (can start immediately)

**Model:** sonnet - thêm luật chọn bang

**Status:** done

- [x] Admin bỏ trống `bang`, người được chào có hồ sơ ở bang khác: dùng kênh của bang đó
- [x] Admin chọn `bang`: theo lựa chọn đó
- [x] Người được chào chưa có hồ sơ: theo bang của người chạy lệnh như hôm nay
- [x] Người chạy lệnh không phải Admin: luôn dùng bang của mình như hôm nay
- [x] Test cho bốn trường hợp
