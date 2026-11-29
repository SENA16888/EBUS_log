# Checkpoint P1
Chạy npm run test:education tại repository, 18/18 kiểm thử đạt sau khi thêm AC-16–19. Fixture tổng 64 phút gồm 3 slot 15 phút, 9 phút chuyển trạm, 5 phút giới thiệu và 5 phút thu dọn. Lệnh triển khai lưu snapshot gắn ID sự kiện/lớp; DeliveryLinks đọc từ module chủ. Phản hồi ghim slot/revision và không sửa mẫu. Các thử nghiệm chạy trên SQLite cục bộ với nguồn lực giả lập, chưa có xác nhận của người vận hành thật.

Bắt đầu từ server/education/programs.mjs, components/education/Programs.tsx, scripts/edu-references.mjs và tests/education-p1.test.mjs. Tiếp theo kiểm thử phân phối theo phạm vi và quyền tài chính.
