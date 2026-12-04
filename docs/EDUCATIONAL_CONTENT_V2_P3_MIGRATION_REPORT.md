# Đối soát dữ liệu và diễn tập phục hồi — Phase 3

**Số hồ sơ hiện tại trên production chưa xác định.** Mốc 40 dự án, 4 album là quan sát trước đây. Trong phạm vi repository và các bản xuất có tên liên quan đã khảo sát, chưa tìm thấy bản xuất thực được cấp phép. Phiên làm việc không có token đọc riêng cho collection giáo dục. Không dùng tài khoản mặc định của công cụ quản trị để đọc dữ liệu thật.

| Tập dữ liệu | Album | Dự án | Sai lệch so với nguồn của chính tập đó |
|---|---:|---:|---|
| Giao diện từng quan sát | 4 | 40 | Không có snapshot nguồn cùng thời điểm |
| Production hiện tại | Chưa xác định | Chưa xác định | Chờ bản xuất và thời điểm đọc |
| Fixture đầu vào | 2 | 3 | pilot-halloween có 2, pilot-spring có 1 |
| SQLite sau nhập, nhập lại và restore vào file mới | 2 | 3 | 0 sai lệch trong lần đối chiếu bản đã phục hồi |
| Firestore Emulator sau nhập lại và khởi động tiến trình mới từ bản export | 2 | 3 | 0 sai lệch nguồn legacy. Khôi phục được 1 lần triển khai, 1 phản hồi, 23 bản ghi audit |

Chênh lệch fixture so với mốc quan sát là −2 album, −37 dự án. Hai tập có nguồn khác nhau. Không thể dùng chênh lệch này để suy ra dữ liệu khách hàng bị mất.

## Công cụ và quy trình có thể tái hiện

| Bước | Lệnh | Kết quả |
|---|---|---|
| Xuất khi chủ dữ liệu đã cấp quyền đọc | `node scripts/edu-export.mjs <project-đã-duyệt> albums.local` | Lấy token ngắn hạn từ EDU_FIRESTORE_READ_TOKEN, chỉ gửi GET tới educationActivities của Firestore mặc định. Cố định readTime cho mọi trang, chặn redirect, kiểm tra ID, dữ liệu lồng và xuất một file mới với cờ wx. In readTime, số theo album, chênh lệch baseline và SHA-256. |
| Kiểm kê nguồn | `npm.cmd run education:migrate -- albums.local` | Chạy dry-run trong bộ nhớ. Đọc danh sách created/mapped/skipped/flagged/errors và số theo album. |
| Nhập vào bản sao SQLite | `npm.cmd run education:migrate -- albums.local --apply-local rehearsal.sqlite` | Khi bổ sung bản ghi hoặc metadata vào file đã có, tạo bản backup bằng SQLite Backup API trước khi ghi. Trùng ID với nguồn khác dừng trong transaction. |
| Đối chiếu sau nhập và sau restart | `node scripts/edu-reconcile.mjs albums.local rehearsal.sqlite` | Mở DB read-only. Trả số theo album, tổng nguồn/đích, danh sách ID thiếu/thừa, sai metadata/membership, nội dung gốc, steps/BOM/URLs/bài học trong revision gốc. Exit code 2 báo sai lệch. |
| Kiểm tra lặp và restore | Chạy lại apply, đối chiếu, sao backup sang **file mới**, chạy reconcile ở tiến trình mới trên file đó | Lần apply thứ hai tạo 0 record. Test chủ động đổi một bước trên bản thử và phát hiện sai lệch. |

Dùng tài khoản có quyền đọc được chủ dữ liệu duyệt, chuyển token qua kênh quản lý bí mật. File .local, DB và backup mặc định được Git bỏ qua. Với dữ liệu thực cần lưu vào vị trí được tổ chức phê duyệt, giới hạn truy cập và thống nhất thời hạn giữ. Dữ liệu trao đổi gồm số lượng và ID sai lệch nên cũng cần được quản lý. [Firestore List Documents](https://docs.cloud.google.com/firestore/docs/reference/rest/v1/projects.databases.documents/list)

## Điều được đối chiếu

- Giữ riêng ID Firestore của album, ID project trong themes, thứ tự thành viên, bản gốc project và metadata gốc album. Giữ thời lượng thô cùng giá trị phút đã phân tích, đường dẫn ảnh/tài liệu, ID và thứ tự bước, thiết bị/gói, trackId/lessonId. Trường nguồn bổ sung còn trong bản đối chứng. Đối chiếu xác nhận giá trị URL và ID được giữ. Việc bên ngoài còn phục vụ URL cần kiểm tra riêng.
- Tên trùng được gắn cờ và giữ từng ID. Thiếu ID, cùng ID xuất hiện ở hai project, album và document ID không khớp, kiểu Firestore chưa hỗ trợ hoặc số vượt độ chính xác JSON đều dừng. Đọc lỗi giữa chừng không tạo file xuất hoàn tất. Các khóa object trong fingerprint mới có thứ tự ổn định, thứ tự mảng vẫn có ý nghĩa nghiệp vụ.
- Bản SQLite cũ thiếu metadata album được bổ sung khi nguồn đối chiếu khớp. Bản chỉnh sửa V2 độc lập với legacy được đếm riêng. So sánh membership hiện hành với nguồn sẽ nêu khác biệt để người phụ trách quyết định nếu album đã được biên tập.
- Emulator dùng cùng hàm migrate và reconcile với adapter Firestore. Diễn tập export chính thức của emulator, dừng, khởi động tiến trình mới, import, đọc lại album/project, so sánh revision chương trình, snapshot sự kiện, phản hồi và audit. [Kết quả kiểm thử](evidence/education-p3/regression.txt)

## Điều kiện mở hạng mục dữ liệu thật

Chủ dữ liệu cần duyệt project, collection, danh tính đọc hoặc cấp bản xuất có dấu thời gian, nơi lưu bản sao và người nhận báo cáo chênh lệch. Cần chạy trên bản sao để lấy số thật, dung lượng record lớn nhất và danh sách liên kết mồ côi so với các danh mục chuẩn được phép đọc. Nếu nguồn trống, cần xác minh collection model và vị trí dữ liệu legacy trước khi coi số đếm là kết quả cuối. Trình xuất chỉ đọc collection model hiện tại. Chưa nhập production, chưa thử PITR/backup có phí và chưa xác nhận RPO/RTO cloud.
