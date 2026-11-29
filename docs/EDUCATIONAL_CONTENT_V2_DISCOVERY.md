# Educational Content OS • Checkpoint Phase 0

## Kiến trúc đã kiểm tra
Ứng dụng React 19 / Vite 6 / TypeScript chuyển tab trong App.tsx bằng AppTab. Layout quản lý menu. EducationContentManager nhận activities, inventory, packages, learningTracks và callback mở bài. EinsteinHouseOS và EventManager dùng cặp activityId/themeId ở trạm. MakerCourseManager dùng ID lớp. AccessManager và services/accessControl.ts cấu hình EDUCATION_VIEW/EDIT. Quyền duyệt V2 cần định danh đã xác thực phía máy chủ.

services/firebaseService.ts dùng Firestore client, đăng nhập ẩn danh và đồng bộ AppState theo collection. LoginModal và handleLoginByPhone không tạo chứng thực backend tương ứng với role trong UI. README có ví dụ rule test mở. Không có bộ rule đã triển khai để kiểm tra trong repo. Không thể tin role hoặc userId do client gửi. Bản nháp, test, chi phí và ghi chú V2 phải ở ngoài AppState mà trình duyệt tải toàn bộ.

EducationActivity (album) chứa EducationTheme[] (project), các bước có ID, ảnh và tài liệu là URL, BOM tham chiếu ITEM/PACKAGE/LINK, bài học tham chiếu trackId/lessonId. Legacy editor gửi toàn bộ danh sách khi nhập, xóa trực tiếp, nhãn đồng bộ tĩnh. Không có concurrency token hoặc phân biệt hai dự án trùng tên. Tên không phải khóa. Seed constants.ts có 1 album Robot Alpha 1E và 3 dự án. 40 trong đặc tả chỉ là số quan sát UI. Không đọc production.

## Kế hoạch và checkpoint
1. Phase 0 baseline: npm run build thành công (cảnh báo chunk); npm run test:rnd 24/24; npm run typecheck lỗi sẵn trong App, Dashboard, EventManager, SalesManager và module khác. normalizeRDState thiếu import ở đường khởi tạo, cần sửa để vào được app. Không có AGENTS.md. Bảo toàn file Markdown chưa track của người dùng.
2. P0: adapter giữ nguyên album, project và mọi liên kết cũ; collection membership theo ID. Không suy diễn tuổi/nguồn/BOM. Core → revision → variant → revision. Nháp và approved riêng, review/test gắn revision. Migration offline mặc định chỉ đọc. Bổ sung API Node dưới cùng origin; SQLite tích hợp Node 24 dùng cho triển khai một máy/local, transaction nguyên tử, không thêm dịch vụ cloud. Dữ liệu V2 độc lập với autosave cũ. Kiểm thử AC-01–15,22.
3. P1: program revision chứa slot ghim revision, snapshot cho event/lớp, feedback, tính BOM và cảnh báo. Kiểm thử AC-16–19.
4. P2: projection allowlist có scope, revoke và đề xuất có nguồn; cấu hình thương mại cần phê duyệt thật. Kiểm thử AC-20–21 và regression.
5. Cờ VITE_EDUCATION_V2 mặc định tắt. Đảo giao diện bằng cờ, lưu lại DB V2 và bản xuất nguồn. Không chuyển đổi ngược bằng xóa bản ghi mới. Các checkpoint tiếp theo và kết quả thực tế ở docs/.

## Điều kiện môi trường
API cần phiên phía server do nguồn danh tính tin cậy cấp. Phiên demo chỉ thuộc máy chủ pilot cục bộ độc lập. Việc liên kết UID thật, xác nhận chính sách Sale, thử dạy và triển khai production thuộc người có thẩm quyền.
