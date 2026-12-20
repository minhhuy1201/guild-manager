# Triển khai Liên đoàn Mèo Mập: việc người vận hành phải làm

Spec: [`docs/specs/federation.md`](../../specs/federation.md). Quyết định sau khi duyệt:
[`docs/decisions/federation.md`](../../decisions/federation.md).

Tài liệu này liệt kê việc **người** phải làm ngoài code: trên Discord, trên Vercel, và trong app sau
khi deploy. Làm theo đúng thứ tự; mỗi bước ghi rõ vì sao thứ tự đó quan trọng.

## A. Chuẩn bị trên Discord (trước khi merge)

Làm trên server Discord thật của liên đoàn. Không cần copy role id bằng tay: app cho chọn role và kênh
từ dropdown.

1. **Role bang.** Server có hai role: một cho Mèo Mập Giang Hồ, một cho Mèo Mập Lon Ton. Role Giang Hồ
   có thể chính là role đang dùng cho `DISCORD_GUILD_ROLE_ID`.
2. **Mỗi người đúng một role bang.** Mở Server Settings → Roles → từng role bang → Manage Members, đối
   chiếu hai danh sách. Ai có cả hai role sẽ bị từ chối đăng nhập (`trung-role-bang`) cho tới khi gỡ
   một role. Ai không có role nào sẽ bị từ chối (`khong-thuoc-bang`), trừ khi bang của họ chưa nối
   Discord (xem C2).
3. **Role phái.** Server có tám role, một cho mỗi phái: Cửu Linh, Huyền Cơ, Huyết Hà, Long Ngâm, Thần
   Tương, Thiết Y, Toái Mộng, Tố Vấn. Mỗi người nên có đúng một: có đúng một thì phái trong app được
   ghi đè theo role ở mỗi lần đăng nhập; không có hoặc có nhiều hơn một thì app giữ phái đang lưu.
4. **Kênh của Lon Ton.** Lon Ton có kênh riêng cho bảy mục đích: bang chiến, báo bận, nghịch thuỷ hàn,
   khám acc, thông báo chung, admin alert, POV. Kênh dùng chung cho cả hai bang (ví dụ khám acc) chọn
   cùng một kênh ở cả hai bang.
5. **Bot nhìn thấy kênh.** Bot của production Discord Application phải đọc và gửi được tin trong mọi
   kênh ở bước 4. Kênh riêng tư cần cấp quyền cho role của bot.

## B. Chuẩn bị trên Vercel (trước khi merge)

6. **Thêm `DISCORD_GUILD_ID` vào env của project API** (đã làm 2026-12-20) (id server: Discord Developer Mode → chuột phải
   vào server → Copy Server ID). Biến này trở thành bắt buộc khi API khởi động, vì đăng nhập và tab cấu
   hình cần nó. Thiếu nó thì API không boot, và web app không có backend nào khác, nên cả site sập.
   Giá trị giống hệt dòng `DISCORD_GUILD_ID` trong `apps/api/.env.production`.
7. **Chưa xoá** `DISCORD_GUILD_ROLE_ID` và bốn biến `DISCORD_*_CHANNEL_ID`. Code mới không đọc chúng
   nữa, nhưng giữ lại để copy giá trị ở bước C2 và để quay lui được.

## C. Sau khi deploy

Merge PR thì CI chạy migration rồi mới deploy. Sau migration, mọi dữ liệu cũ thuộc Giang Hồ, và cả hai
bang ở trạng thái **chưa nối Discord** (chưa có role bang): thành viên cũ vẫn đăng nhập như hôm nay,
người mới thì chưa vào được.

8. **Đăng ký lại lệnh Discord** từ máy của developer, vì các lệnh quản trị có thêm option `bang`:

   ```
   DISCORD_ENV_FILE=.env.production pnpm --filter api discord:register
   ```

9. **Đăng nhập bằng tài khoản ADMIN.** Discord sẽ hỏi đồng ý quyền mới (đọc thông tin thành viên trong
   server); mọi người đều gặp màn hình này một lần.
10. **Cấu hình Giang Hồ.** Logo → chọn "Mèo Mập Giang Hồ" → `/thiet-lap` → tab "Bang hội":
    - Role bang: chọn role Giang Hồ. Từ lúc này Giang Hồ đã nối Discord, và luật role áp dụng cho mọi
      thành viên Giang Hồ không phải ADMIN.
    - Bốn kênh bang chiến, báo bận, nghịch thuỷ hàn, khám acc: chọn đúng kênh mà bốn biến env ở bước 7
      đang trỏ tới.
    - Ba kênh thông báo chung, admin alert, POV: migration đã chuyển cấu hình cũ sang Giang Hồ; chỉ
      cần kiểm tra lại.
11. **Role phái** (cùng tab, khối "Role phái", chỉ ADMIN thấy): chọn tám role, mỗi phái một role. Làm
    một lần cho cả liên đoàn.
12. **Cấu hình Lon Ton.** Logo → chọn "Mèo Mập Lon Ton" → tab "Bang hội": chọn role bang và bảy kênh.
    Từ lúc này người có role Lon Ton đăng nhập được.
13. **Phong Đương Gia cho Lon Ton.** Người đó đăng nhập trước (bước "Hoàn tất hồ sơ" tạo dòng của họ).
    Sau đó ADMIN, đang chọn bang Lon Ton, vào tab Thành viên và đổi role của họ thành Đương Gia. Mỗi
    bang tối đa 5 Đương Gia.

## D. Kiểm tra sau khi cấu hình

14. Tài khoản có role Lon Ton (chưa từng đăng nhập): qua bước xác nhận tên ingame, rồi vào `/diem-danh`
    của Lon Ton, không thấy dữ liệu Giang Hồ.
15. Tài khoản có cả hai role bang: bị từ chối với câu nhắc gỡ một role.
16. Tài khoản không có role bang: bị từ chối với câu "chưa có quyền vào app".
17. `/nhac-diem-danh pham-vi:week bang:lon-ton` trên Discord: chỉ nhắc thành viên Lon Ton, chỉ về trận
    của Lon Ton.
18. `/nhat-ky`: có dòng cho các thao tác cấu hình ở bước 10-13.

## E. Dọn dẹp

19. Khi bước D đạt: xoá `DISCORD_GUILD_ROLE_ID` và bốn biến `DISCORD_*_CHANNEL_ID` khỏi Vercel và khỏi
    `apps/api/.env.production`.
20. Xoá `NEXT_PUBLIC_DISCORD_GUILD_ROLE_ID` và `NEXT_PUBLIC_DISCORD_BAO_BAN_CHANNEL_ID` khỏi env của project web trên Vercel. Code mới không đọc chúng: thông báo thủ công của Xếp team lấy role bang và kênh Báo bận từ cấu hình Discord của bang đang chọn. Chỉ xoá sau khi deploy; trước đó build cũ còn cần chúng.
21. Trong tab Thành viên, lọc "chưa liên kết Discord" và xoá các dòng thừa sinh ra khi một người tự
    đăng nhập trước khi dòng tạo sẵn của họ được gán `discordId`.

## Môi trường local

Local dùng một Discord Application và một server thử khác production (`docs/development.md` §3). Muốn
thử luồng đăng nhập theo role ở local thì server thử cần hai role bang và vài role phái, `DISCORD_GUILD_ID`
trong `apps/api/.env` trỏ vào server thử, rồi làm lại bước 8-12 với `DISCORD_ENV_FILE` mặc định.

## Chưa xác minh

- Bot lấy danh sách role bằng `GET /guilds/{guild.id}/roles`; tài liệu Discord mới chỉ kiểm tra được
  một phần. Bot lấy danh sách kênh của server chưa được kiểm tra. Ticket cấu hình gọi thử cả hai trước
  khi xây màn hình; nếu bot thiếu quyền thì bước A5 sẽ có thêm quyền cần cấp.

## Lưu ý sau deploy

- Nút điểm danh Discord đã đăng trước deploy mang id cũ `gw-<ngày>`; chúng báo "không tìm thấy" cho tới khi chạy lại `/diem-danh`.
