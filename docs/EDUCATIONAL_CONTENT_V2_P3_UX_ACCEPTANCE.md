# Nghiệm thu thao tác nhân viên — Phase 3

**Ba luồng nghiệp vụ chạy được với dữ liệu giả lập.** Chrome headless dùng profile tạm và API loopback. Màn hình module được chụp ở desktop 1440×900, tablet 834×1112 và mobile 390×844 CSS pixel. Mỗi ảnh có kiểm tra tràn ngang. Đây là lần kiểm thử kỹ thuật, chưa phải buổi nghiệm thu với nhân viên.

| Luồng | Thao tác và kết quả quan sát | Bằng chứng |
|---|---|---|
| Nhập ý tưởng | Nhấn “+ Mô-đun lõi”, nhập một tên, tạo và mở hồ sơ nháp. Các thông tin chuyên sâu có thể điền sau. | [Thư viện desktop](evidence/education-p3/01-desktop-library.png) · [Tạo ý tưởng](evidence/education-p3/04-quick-idea.png) |
| Biên tập và kiểm chứng | Tìm không dấu, mở Hàng đợi R&D, chọn hồ sơ và sửa nháp. Tablet hiển thị nhãn phía trên ô nhập để tránh bẻ dòng tên trường. Autosave thông báo thành công. Lỗi 503 và chế độ offline của Chrome giữ nguyên chữ đang sửa trong tab, kết nối lại và lưu thành công qua reload. Luồng người rà được kiểm thử qua API. | [Biên tập tablet](evidence/education-p3/03-tablet-editor.png) · [Chi tiết mobile](evidence/education-p3/02-mobile-detail.png) |
| Tra cứu và đóng gói | Xem vai trò nhân viên trên mobile, đọc phần an toàn và bước thực hiện. Trong gói, tên hoạt động và thời lượng được ưu tiên. Dự toán cho biết số cần, tồn khả dụng khi đọc kho và thời điểm chụp số. Người rà thấy phản hồi kèm hoạt động và dự án R&D liên quan. | [Chương trình](evidence/education-p3/05-program-feedback.png) · [Phản hồi R&D](evidence/education-p3/06-review-feedback.png) |

## Kịch bản xuyên suốt “Ngày hội hình học”

1. Biên tập viên tạo mô-đun **Nhận biết trục đối xứng** và chuyển rà soát. Người rà khác tác giả ghi kết quả, duyệt bản lõi.
2. Tạo hoạt động **Gấp giấy tìm trục đối xứng** ghim đúng revision lõi, liên kết dự án R&D **Hình học thực hành**. Người rà xác nhận bốn lĩnh vực, cho phép thử, ghi kết quả và minh chứng giả lập, sau đó duyệt.
3. Lập chương trình cho 12 người với 5 phút mở đầu, 15 phút hoạt động, 5 phút thu dọn. BOM cần 12 tờ giấy. Tồn khả dụng tại lần đọc là 50. Lưu bản gói và có người thứ hai duyệt.
4. Ghim gói vào sự kiện **Đoàn EH thử nghiệm**, thêm hướng dẫn chuẩn bị theo bàn. Nhân viên tải hướng dẫn. Test đối chiếu đúng revision và nhu cầu giấy. Kho vẫn còn 50 trong fixture.
5. Nhân viên ghi nhận “Cần thêm thời gian để so sánh hai nửa hình.” Người rà đọc lại từ gói, đối chiếu delivery, revision và dự án R&D. Sau khởi động lại emulator vẫn tìm thấy feedback của đúng snapshot.

Các thay đổi trạng thái trong kịch bản đi qua HTTP với ba vai trò. Chrome trực tiếp thực hiện tạo ý tưởng, tìm kiếm, biên tập, lưu lỗi/thử lại, xem kết quả gói và điều hướng. Test không mô phỏng từng lần nhấn nút duyệt trong trình duyệt. Mã kịch bản được dùng trên pilot SQLite và Firestore Emulator. [Kịch bản](../tests/education-scenario.mjs) · [Kiểm thử Chrome](../tests/education-browser.mjs) · [Kiểm thử adapter Firestore](../tests/education-firestore-emulator.mjs)

## Phần đã rà và phần chờ

Trên mobile, phần cảnh báo hồ sơ cũ và bốn mục an toàn xuất hiện trước hướng dẫn. Ảnh nguồn lỗi hiển thị biểu tượng thay thế. Các nút trên màn nhỏ có chiều cao tối thiểu 44 px. Kiểm tra điều hướng dùng ứng dụng App thật với Firebase fixture, mở Kho, Elearning, Gói thiết bị, Báo giá, Khóa học STEM, Sự kiện, Thiết bị tương tác rồi quay về Nội dung GD. V1 được kiểm tra riêng khi tắt cờ.

Chưa đo thời gian thao tác của nhân viên, kiểm tra iOS/Safari, trình đọc màn hình hoặc thiết bị hiện trường. Chưa kiểm tra cuộc gọi Google thật từ tablet/điện thoại. Khi được duyệt staging, mời ít nhất một biên tập viên, một người kiểm chứng và một điều phối viên tự thực hiện kịch bản, ghi chỗ cần trợ giúp, thời gian tìm hoạt động và xác nhận họ phân biệt được nhu cầu dự kiến với tồn kho hiện hành.
