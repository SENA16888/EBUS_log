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

## Gửi thẻ online qua Zalo

1. Mở thẻ và chọn **Gửi thẻ / Zalo**. Hệ thống chuẩn bị liên kết riêng, đồng thời đưa lịch sử của người đang dùng thẻ lên trang theo dõi.
2. Chọn mẫu **Gửi thẻ thành viên** hoặc **Thông báo sau gia hạn**. Nội dung được điền sẵn tên, barcode, nhựa còn lại, hạn dùng và link. Có thể sửa lời nhắn trước khi sao chép.
3. Bấm **Sao chép tin nhắn**, dán vào cuộc trò chuyện Zalo của phụ huynh. Bấm **Tải ảnh barcode (PNG)** rồi đính kèm ảnh đó. Nếu điện thoại hỗ trợ chia sẻ tệp, **Chia sẻ qua ứng dụng** mở menu gửi cả ảnh và nội dung; chọn Zalo trong menu của thiết bị.
4. Có thể dùng **Sao chép link** hoặc **Xem trang phụ huynh** để kiểm tra trước khi gửi.

Phần mềm chuẩn bị nội dung để người quản lý gửi, không tự gửi tin vào tài khoản Zalo. Tin nhắn là thông tin tại thời điểm soạn; phụ huynh mở link để xem số dư hiện tại.

Trang phụ huynh hoạt động trên điện thoại, không yêu cầu đăng nhập phần mềm. Trang hiển thị tên, barcode có thể phóng to/tải PNG, ngày mua, hạn dùng, nhựa còn lại, nhựa đã dùng, tổng số lần in và lịch sử in/gia hạn. Trang tự tải lại mỗi 30 giây khi đang mở, khi quay lại tab và khi bấm **Tải lại**. Ghi chú lượt in được hiển thị cho phụ huynh; ghi chú thu tiền, số điện thoại, người thao tác và lịch sử chủ thẻ cũ không được đưa vào dữ liệu trang này.

Mỗi liên kết chứa mã ngẫu nhiên 256 bit, không sử dụng barcode làm khóa truy cập. Người có link có thể xem thẻ; chỉ gửi trong cuộc trò chuyện của đúng phụ huynh. Khi reset thẻ, liên kết cũ bị vô hiệu hóa trong cùng giao dịch reset; trang cũ không chuyển sang người mới. Bấm **Gửi thẻ / Zalo** cho người mới để tạo một link khác.

### Địa chỉ online và lưu trữ

- Link có dạng `https://dia-chi-phan-mem/#printing3d=<ma-rieng>`, giữ nguyên thư mục con của địa chỉ đang mở. Không cần cấu hình server rewrite cho đường dẫn mới.
- Mặc định dùng địa chỉ đang chạy phần mềm. Nếu cần soạn từ một môi trường khác, cấu hình `VITE_PUBLIC_APP_URL` bằng địa chỉ online của bản đã triển khai. Link localhost không dùng được trên máy phụ huynh.
- `printing3dPublicCards/{token}` chứa bản thông tin đã lọc; subcollection `entries` chỉ chứa lịch sử in/gia hạn của người hiện tại. Không đọc `AppState` hoặc collection nội bộ khi mở trang phụ huynh.
- Khi tạo link cho thẻ có sẵn, lịch sử được sao chép theo lô tối đa 400 bản ghi. Link chỉ được kích hoạt sau khi hoàn tất và xác nhận phiên bản thẻ không thay đổi. Bản chuẩn bị bị lỗi giữ `active: false`, không tạo link sử dụng được; có thể dọn các bản chuẩn bị lỗi bằng công cụ quản trị sau này.
- Khi thẻ đã có link, mỗi lần in, gia hạn hoặc sửa tên sẽ cập nhật bản dành cho phụ huynh cùng giao dịch với thẻ. Reset ghi đè bản công khai cũ bằng trạng thái ngừng hoạt động, giữ lịch sử quản trị nguyên vẹn.

### Firestore khi triển khai

Trang phụ huynh đọc trực tiếp bản dữ liệu đã lọc, không gọi đăng nhập ẩn danh. Môi trường triển khai cần cho phép đọc document công khai theo token; không cho phép liệt kê toàn bộ `printing3dPublicCards`. Quyền đọc subcollection `entries` phải phụ thuộc document cha có `active == true`. Quyền ghi phải dành cho nhân sự được xác thực ở máy chủ, không cấp cho người chỉ có link.

Mã nguồn hiện có của ứng dụng dùng Anonymous Auth và quyền nhân sự phía giao diện; phần này không thay thế xác thực nhân sự bằng cơ chế mới, và chưa chỉnh rules của Firebase thật. Không dùng wildcard `allow read, write: if true` trong hướng dẫn phát triển cũ làm bảo vệ dữ liệu khi phát hành cho khách. Cần đối chiếu rules thực tế với các điều kiện trên trước khi đưa link ra ngoài; chặn danh sách và ghi dữ liệu phải được thực thi ở Firestore, không chỉ ở giao diện. Các collection riêng giúp cấu hình quyền này mà không phải công khai dữ liệu thẻ nội bộ.

## Kiểm tra cho lập trình viên

- `npm run test:printing3d`: nghiệp vụ ngày, số dư, reset, phân quyền, giao dịch nguyên tử, lỗi mạng, xung đột phiên bản, lọc dữ liệu công khai, liên kết và bản chuẩn bị lịch sử bằng Firebase giả lập trong bộ nhớ.
- `npm run test:printing3d:browser`: kiểm tra App và giao diện bằng Chrome/Edge headless, với dữ liệu thử lưu cục bộ, không ghi vào Firebase thật. Có thể đặt `CHROME_BIN` nếu trình duyệt ở đường dẫn khác. Cần truy cập Tailwind CDN như ứng dụng hiện tại; khi kiểm tra ngoại tuyến, đặt `TAILWIND_TEST_SCRIPT` đến bản sao script CDN đã tải về.
- `npm run build`: tạo bản production.

Chưa thử máy quét/máy in vật lý hoặc quyền Firestore của môi trường thật. Không tự động triển khai/publish mã nguồn.
