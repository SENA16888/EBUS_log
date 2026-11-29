# Checkpoint P0
Báo cáo khảo sát nằm trong EDUCATIONAL_CONTENT_V2_DISCOVERY.md. Dùng Node 24, chạy `npm run test:education`, sau đó `npm run education:pilot`. File xuất legacy là nguồn đối chiếu cho migration.

Đã chạy 14 test domain/persistence cho AC-01–13 và AC-22. Build Vite đạt. Chrome headless trên localhost đạt kiểm tra preview, thiết bị di động 390px, ảnh hỏng và liên kết Elearning/giáo cụ của fixture. Chrome trong sandbox timeout; chạy lại cùng kịch bản với profile tạm ngoài sandbox thành công. Khác biệt phạm vi so với kiểm thử production được ghi trong báo cáo cuối.

Backend giữ revision, quyền và hồ sơ V2 ngoài dữ liệu Firestore tải vào client. Bật giao diện bằng VITE_EDUCATION_V2=true sau khi có backend cùng origin và danh tính đáng tin cậy. Hai ứng viên pilot là nháp về mạch kín và hiện tượng tạo khí. Không có xác nhận thử nghiệm thật. Bước tiếp theo là nối chương trình với revision đã duyệt, lần triển khai và phản hồi.
