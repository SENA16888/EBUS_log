# Checkpoint P2 • 29/11/2026

Bản phát hành theo kênh nằm trong server/education/distribution.mjs và components/education/Distribution.tsx. Mỗi bản đối ngoại ghim một revision nội bộ đã duyệt. Người biên tập soạn nội dung đối ngoại, chọn kênh và tư liệu. Người khác xác nhận bản xem trước, quyền tư liệu, quyền riêng tư và điều kiện tại nhà nếu dùng kênh gia đình. Thu hồi vô hiệu hóa API cho lần đọc sau. Bản đã được người nhận tải về không thể thu hồi từ xa.

Các scope hiện có là web, family, school, partner, elearning, sale. Kênh web/gia đình cho phép truy cập bản đã phát hành theo ID. Các kênh khác yêu cầu capability của đối tượng nhận hoặc người xuất bản. Đếm lượt dùng từ biên nhận do actor có quyền usage gửi, chống đếm lại cùng biên nhận. Tài liệu chia sẻ chỉ nhận URL HTTPS ở danh sách host cho phép. Giá chỉ lấy từ bản chính sách đã xác nhận cho đúng revision. Tác nhân máy chỉ gửi đề xuất có nguồn. Người rà ghi nhận hoặc từ chối, quyết định được ghi audit.

Kiểm tra lại bằng `npm run test:education`. Test P2 gồm scope, duyệt độc lập, thu hồi, từ chối trường nhạy cảm, giá theo chính sách, đề xuất agent, chữ ký phiên, quyền HTTP và ghi đồng thời. Các quyết định phát hành trong test chỉ dùng fixture.

Bàn giao vận hành, ma trận AC, giới hạn xác minh và hướng dẫn rollback nằm trong EDUCATIONAL_CONTENT_V2_IMPLEMENTATION_REPORT.md. Bước tiếp theo ngoài môi trường local là nghiệm thu do R&D/vận hành thực hiện với dữ liệu được cấp phép. Việc ký duyệt nội dung thật, chính sách tài chính, quyền và phát hành production vẫn cần người có thẩm quyền.
