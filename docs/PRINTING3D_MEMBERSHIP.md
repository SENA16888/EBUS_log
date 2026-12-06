# Quản lý thành viên in 3D

Module **Thành viên in 3D** nằm trong thanh điều hướng, ngay dưới Khóa học STEM.

## Quy trình sử dụng

1. **Phát hành thẻ**: tạo barcode mới hoặc nhập mã số đã in sẵn (6–24 chữ số). Có thể nhập tên thành viên và SĐT bố mẹ; cả hai đều không bắt buộc. Barcode được giữ nguyên, kể cả khi reset thẻ.
2. **Thu tiền / Gia hạn**: nhập số tiền đã nhận, chọn 30 ngày (mặc định) hoặc 1 tháng lịch, rồi xác nhận đã thu tiền. Mỗi lần cộng 1.000g nhựa. Thẻ vừa phát hành có 0g và chưa có hạn dùng cho đến lần thu tiền đầu tiên.
3. **Quét thẻ**: đặt con trỏ vào ô quét, dùng máy quét hoạt động như bàn phím và gửi Enter cuối mã. Có thể gõ tay và bấm Tra cứu. Hệ thống đọc thẻ mới nhất từ máy chủ và hiển thị lịch sử in, số dư, hạn dùng.
4. **Ghi nhận in**: nhập tổng số gam, số lần in (mặc định 1), ghi chú đã in gì. Ngày giờ và người ghi nhận được lưu tự động. Tổng gam chỉ trừ một lần, không nhân với số lần in.
5. **Reset thẻ** khi giao cho người khác: nhập lại barcode để xác nhận. Nhập tên/SĐT mới nếu có. Số dư, thống kê in và hạn dùng về 0; người mới cần đóng tiền để kích hoạt. Người cũ và lịch sử vẫn tra cứu được qua **Gồm cả người dùng trước**.

**Thông tin** dùng để sửa tên/SĐT của cùng người dùng. Khi chuyển chủ thẻ phải dùng **Reset thẻ** để tách số dư và lịch sử.

## Quy tắc kỳ hạn và nhựa

- Gia hạn khi còn hạn: cộng kỳ mới vào thời điểm hết hạn cũ.
- Gia hạn khi đã hết hạn: kỳ mới bắt đầu lúc xác nhận thu tiền.
- Nhựa còn dư không mất khi hết hạn; cùng người dùng gia hạn sẽ được cộng thêm 1.000g. Ví dụ: dùng 350g trong kỳ đầu → còn 650g → gia hạn lần nữa có 1.650g.
- 30 ngày tương đương 30 × 24 giờ. Một tháng lịch giữ ngày và giờ theo múi giờ Việt Nam; nếu tháng sau không có ngày đó thì lấy ngày cuối tháng. Ví dụ: 31/01/2026 → 28/02/2026.
- Hết hạn tại đúng thời điểm hiển thị. Không cho ghi nhận in khi chưa kích hoạt, đã hết hạn hoặc nhựa không đủ.
- Số gam hỗ trợ tối đa hai chữ số thập phân; số lần in là số nguyên dương.
- Ngày mua là thời điểm thu tiền đầu tiên của người dùng hiện tại. Mỗi lần thu tiền tiếp theo có lịch sử riêng gồm tiền, thời điểm, kỳ hạn và số dư sau gia hạn.
- Số lượng thẻ đã phát hành tính theo barcode vật lý. Reset không tăng số lượng thẻ.

## In barcode

Chọn **In barcode** ở chi tiết thẻ hoặc chọn nhiều thẻ trong danh sách rồi bấm **In**. Cửa sổ xem trước in tem 60 × 25 mm; mỗi tem chỉ có barcode CODE128 và số barcode, không in thông tin cá nhân. In ở tỷ lệ 100%, tắt đầu/chân trang của trình duyệt. Kiểm tra một tem bằng máy quét thực tế trước khi in hàng loạt.

## Phân quyền và dữ liệu

- `PRINTING3D_VIEW`: xem, tra cứu, xem lịch sử và in barcode.
- `PRINTING3D_EDIT`: phát hành, sửa thông tin, thu tiền gia hạn, ghi nhận in.
- `PRINTING3D_RESET`: reset thẻ. Quyền này tách riêng với quyền sửa.
- Admin có đủ quyền. Quản lý mặc định được cấp cả ba quyền; tài khoản quản lý cũ được chuyển một lần từ phiên bản quyền 6 sang 7. Nhân viên chỉ được sử dụng khi được cấp quyền trong Quản lý phân quyền.
- Collection `printing3dCards`: một document cho mỗi barcode, lưu chủ hiện tại, kỳ hạn, tổng số gam/lần in và phiên bản.
- Collection `printing3dEntries`: lịch sử bất biến của các thao tác. Mỗi lượt sử dụng có `membershipId` riêng. Reset lưu ảnh chụp dữ liệu cũ trong lịch sử.
- Thẻ và bản ghi lịch sử được ghi trong cùng Firestore transaction. Thao tác từ phiên bản cũ bị từ chối thay vì ghi đè số dư. Các collection này không tham gia cơ chế autosave toàn bộ `AppState`.
- Chỉ báo thành công sau khi máy chủ xác nhận. Nếu lỗi kết nối, biểu mẫu giữ nguyên để thử lại. Khi gặp xung đột phiên bản: đóng biểu mẫu, tải lại hoặc quét lại thẻ, kiểm tra rồi nhập lại thao tác.
- Danh sách được tải khi mở module/bấm **Tải lại**; quét hoặc mở thẻ luôn đọc lại thẻ từ máy chủ. Module cần kết nối Firebase. Cấu hình Firestore của môi trường triển khai phải cho phép các collection mới theo mô hình truy cập hiện tại; không có thay đổi cấu hình/rules trực tuyến trong lần triển khai mã này.

## Kiểm tra cho lập trình viên

- `npm run test:printing3d`: nghiệp vụ ngày, số dư, reset, phân quyền, giao dịch nguyên tử, lỗi mạng và xung đột phiên bản bằng Firebase giả lập trong bộ nhớ.
- `npm run test:printing3d:browser`: kiểm tra App và giao diện bằng Chrome/Edge headless, với dữ liệu thử lưu cục bộ, không ghi vào Firebase thật. Có thể đặt `CHROME_BIN` nếu trình duyệt ở đường dẫn khác. Cần truy cập Tailwind CDN như ứng dụng hiện tại; khi kiểm tra ngoại tuyến, đặt `TAILWIND_TEST_SCRIPT` đến bản sao script CDN đã tải về.
- `npm run build`: tạo bản production.

Chưa thử máy quét/máy in vật lý hoặc quyền Firestore của môi trường thật. Không tự động triển khai/publish mã nguồn.
