# Website einsteinbus.vn — Hành trình quản lý từ elog (giai đoạn 1)

## Mục đích
Mọi chỉnh sửa nội dung web làm trên elog (ebus-log.vercel.app); einsteinbus.vn đọc dữ liệu đã
phát hành từ Firestore của elog. Giai đoạn 1 chỉ làm **Hành trình**: báo điểm sắp đến và, sau
khi đi, gắn link album Google Drive. Module báo giá web làm sau (người dùng sẽ gửi .md).

## Mục tiêu / không làm / tránh
- Mục tiêu: team thêm/sửa/ẩn điểm Hành trình trong elog, web cập nhật ngay, không cần push code.
- Không làm: báo giá, form đặt lịch ghi vào elog, hiển thị ảnh Drive ngay trên web (chọn **A**:
  chỉ nút "Xem album ảnh" mở Drive), chỉnh các trang khác.
- Tránh: lộ dữ liệu nội bộ (khách hàng, giá, nhân sự). Web chỉ đọc collection công khai
  `webJourneys`, được ghi từ danh sách trường cho phép (allowlist). Web không bao giờ trắng trang:
  nếu không đọc được Firestore thì giữ nguyên nội dung HTML hiện có.

## Cách làm (đã chọn)
Các phương án đã cân nhắc:
1. **Web tĩnh đọc trực tiếp Firestore qua REST, collection công khai riêng** (chọn). Không thêm
   server; giống mô hình `printing3dPublicCards` đã có.
2. Elog xuất file JSON tĩnh rồi deploy web — vẫn phải deploy mỗi lần sửa, trái mục đích.
3. Hàm serverless trên Vercel làm API trung gian — thêm hạ tầng chưa cần ở giai đoạn này.

## Thiết kế
- **Dữ liệu** `webJourneys/{id}`: `title, category ('school'|'residential'|'community'),
  description, coverImageUrl, albumUrl, locationLabel, startDate, endDate, published, eventId?,
  updatedAt`. Id liên kết sự kiện là `event-<eventId>`; điểm cũ dùng id riêng.
- **elog**: module mới **"Website"** (quyền `WEBSITE_VIEW` / `WEBSITE_EDIT`), tab Hành trình:
  danh sách, thêm/sửa/ẩn/xóa; nút "Lấy từ sự kiện" chọn sự kiện elog để điền sẵn tên, địa điểm,
  ngày, ảnh bìa; nút "Nhập 20 điểm cũ" một lần. *(Quyết định của Claude: đặt trong module riêng
  thay vì chèn vào form sự kiện 6.000 dòng — ít rủi ro hơn và là chỗ cho các phần web sau này;
  vẫn liên kết với sự kiện qua `eventId`.)*
- **Web**: `elog-data.js` đọc `webJourneys` (REST, không cần đăng nhập):
  - Trang chủ `#diem-dung-tiep-theo`: điểm `published` có `endDate >= hôm nay` sớm nhất → tên,
    địa điểm, ngày, đếm ngược. Không có thì giữ khối cũ.
  - `case-studies.html`: thay lưới thẻ bằng các điểm `published` đã qua, mới nhất trước; có
    `albumUrl` thì hiện nút "Xem album ảnh". Bộ lọc theo loại giữ nguyên.
- **Firestore rules** (người dùng tự thêm trên Firebase Console):
  web chỉ truy vấn `published == true`, nên mục đang ẩn vẫn kín:
  ```
  match /webJourneys/{id} {
    allow read: if resource.data.published == true || request.auth != null;
    allow write: if request.auth != null;
  }
  ```

## Để lại cho người làm
Giao diện chi tiết của form elog, thông báo lỗi, cách sắp xếp trong danh sách.
