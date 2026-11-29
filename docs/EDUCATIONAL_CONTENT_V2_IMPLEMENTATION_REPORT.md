# Bàn giao Educational Content OS V2

**Ngày 29/11/2026 — phạm vi xác minh: repository EBUS_log, SQLite cục bộ, ứng dụng React và Chrome với dữ liệu giả lập.** Cờ V2 mặc định tắt. Việc mở cho nhân viên thật cần nghiệm thu pilot, thiết lập dịch vụ lưu trữ và nối định danh máy chủ với tài khoản EBUS.

## Xem và thao tác với bản triển khai

Dùng Node 24 có `node:sqlite`. Tại thư mục repository chạy:

```powershell
npm.cmd run education:pilot
```

Mở http://127.0.0.1:4317/pilot/pilot-editor để biên tập, /pilot/pilot-reviewer để rà và duyệt, /pilot/pilot-staff để xem như nhân viên. Ba URL này cấp phiên giả lập trong chế độ pilot trên loopback. Dùng từng cửa sổ với profile trình duyệt riêng khi thử đồng thời. Mở /app-pilot để xem trang trong điều hướng EBUS thật với nguồn Firebase giả lập. Nếu được hỏi đăng nhập trong trang này, nhập 0000000001 (mã fixture). Dừng tiến trình pilot sẽ giải phóng DB trong bộ nhớ.

1. **R&D** mở Hàng đợi R&D để xem trùng tên, hồ sơ thiếu đơn vị, thời lượng hoặc nguồn. Mở một hoạt động, chọn Biên tập bản nháp. Nhập kiến thức, giáo cụ, an toàn, điều kiện dừng và các bước. Nút chọn tài nguyên cho phép dùng lại thuật ngữ, tư liệu hoặc mẫu SOP/rubric. Kiểm tra trạng thái “Đã lưu”.
2. **Người rà soát** mở phần Kiểm chứng và lịch sử. Rà kiến thức, sư phạm, quyền tư liệu và an toàn theo đối tượng. Đối với hoạt động thực hành, cho phép thử có giám sát, ghi nhận điều kiện, kết quả, người thực hiện và bằng chứng. Chỉ dùng bằng chứng giả lập trong môi trường pilot. Bản dùng nội bộ cần đủ điều kiện và quyết định của người khác tác giả.
3. **Nhân viên** tìm theo câu hỏi, mã, tên hoặc thiết bị, lọc tuổi, lĩnh vực, thời lượng, kênh và trạng thái. Mở chi tiết để đọc hướng dẫn, kiểm tra an toàn, tính số lượng hoặc mở bài Elearning. Hồ sơ cũ có nhãn “Chưa kiểm chứng”.
4. **Người lập chương trình** chọn Gói chương trình, thêm các slot từ revision đã duyệt, điều chỉnh số ca, phút nghỉ/chuyển và thời điểm bắt đầu. Kiểm tra tổng thời lượng và nguồn lực trước khi xin duyệt. Chọn sự kiện hoặc lớp để lưu snapshot riêng. Bản đã ghim có thể xem trong trang sự kiện/lớp hoặc tải hướng dẫn nhân viên. Nhân viên gửi phản hồi từ lần triển khai, chọn đúng slot.
5. **Biên tập và phát hành** mở revision đã duyệt, chọn Phân phối và đề xuất R&D, soạn bản cho đúng kênh. Người xuất bản khác tác giả đọc bản xem trước và xác nhận quyền, phạm vi, thông tin riêng tư. Bản tại nhà cần xác nhận riêng. Thu hồi hoặc đình chỉ sẽ chặn các lần tải mới. Giá chào cần chính sách đã phê duyệt gắn đúng revision.

## Checkpoint và mã nguồn

| Giai đoạn | File chính | Phạm vi |
|---|---|---|
| Phase 0 | [Discovery](EDUCATIONAL_CONTENT_V2_DISCOVERY.md) | Khảo sát routing, dữ liệu lồng, quyền, đồng bộ Firebase, baseline và chiến lược rollback |
| P0 | [Checkpoint P0](EDUCATIONAL_CONTENT_V2_P0.md), `services/education/model.mjs`, `server/education/{store,identity,api,workflow,resources}.mjs`, `components/education/{Library,Record,Resources,RevisionTools}.tsx` | Migration, revision, quyền, tìm/lọc, trình biên tập, lưu nháp, kiểm chứng, bộ sưu tập, tư liệu và dự toán |
| P1 | [Checkpoint P1](EDUCATIONAL_CONTENT_V2_P1.md), `server/education/programs.mjs`, `components/education/{Programs,DeliveryLinks}.tsx` | Gói, agenda, ghi snapshot, phản hồi, thống kê và cảnh báo |
| P2 | [Checkpoint P2](EDUCATIONAL_CONTENT_V2_P2.md), `server/education/distribution.mjs`, `components/education/Distribution.tsx` | Quy trình phát hành theo phạm vi, xuất JSON, ghi lượt dùng, đề xuất agent, chính sách giá |

Đây là các checkpoint bằng tài liệu và mã trong working tree. Repo chưa có commit hay tag cho các thay đổi này.

## Dữ liệu, vận hành máy chủ và rollback

- `App.tsx` dùng tab education hiện có. Cờ `VITE_EDUCATION_V2=true` chọn giao diện V2 ở **thời điểm build**. Backend Node đứng sau đường dẫn cùng origin `/api/education/`. Chế độ production của Vite chỉ tạo bundle trình duyệt, cần chạy dịch vụ API riêng.
- Node SQLite lưu hồ sơ, revision, membership, feedback, phát hành và audit trong giao dịch. Ghi đối chiếu version hiện hành, trả 409 khi xung đột. Thư viện gửi tối đa 36 hồ sơ/trang. Server hiện duyệt tập record để tính kết quả và facets. Cần benchmark và index nếu số bản ghi tăng.
- Dịch vụ riêng chạy qua `npm.cmd run education:serve` với `EDU_DB` trỏ ổ lưu bền, `EDU_ACTORS_FILE` là danh bạ quyền máy chủ, `EDU_SESSION_SECRET` là bí mật do người vận hành quản lý. Có thể xác minh JWT RS256 từ cổng định danh tin cậy qua `EDU_IDP_PUBLIC_KEY_FILE`, `EDU_IDP_ISSUER` và `EDU_IDP_AUDIENCE`, ánh xạ claim sub tới subject rồi tới ID tài khoản EBUS và danh sách rights. Cổng đăng nhập phải gửi bearer đã xác thực hoặc cấp cookie phiên có chữ ký cùng origin. Cần cấu hình HTTPS, khóa, thời hạn và luân chuyển khóa khi tích hợp. Không lấy quyền từ role do trình duyệt gửi. EDU_PUBLIC_MEDIA_HOSTS là danh sách host tư liệu công khai đã được cho phép.
- Dùng một **bản xuất đã được phép**, theo mảng EducationActivity. Chạy `npm.cmd run education:migrate -- albums.json` để nhận số lượng theo album, created/mapped/skipped/flagged, lỗi và SHA-256. Để áp dụng lên bản sao local, dùng `npm.cmd run education:migrate -- albums.json --apply-local pilot.sqlite`. Giữ file xuất nguồn và backup file DB trước khi cập nhật DB đã dùng. ID đã có nhưng nguồn khác sẽ dừng giao dịch để đối chiếu.
- Album → collection, project ID → variant ID, bản gốc được lưu đối chứng, thời lượng raw → phút nullable, thiết bị/gói/bài học → reference ban đầu, bước → danh sách có thứ tự. Giữ nguyên văn bản nguồn và số thứ tự. Tên trùng giữ ID độc lập. Legacy cần người duyệt trước khi có thể dùng trong gói mới. Dữ liệu chưa rõ được đưa vào hàng đợi.
- `node scripts/edu-references.mjs export.json pilot.sqlite` nhập whitelist ID/tên sự kiện, lớp, availableQuantity, cấu phần gói và tùy chọn chính sách giá đã duyệt từ bản xuất local. Chi phí thiếu giá được hiển thị chưa xác định. Số tồn và khả năng phục vụ là số dự kiến tại thời điểm của bản xuất, cần cập nhật nguồn trước mỗi đợt lập chương trình.
- Rollback giao diện bằng cách tắt cờ và build lại. Cơ sở dữ liệu V2 tiếp tục lưu các bản mới. Thư viện cũ đọc dữ liệu lồng legacy, nên nội dung mới tạo ở V2 chỉ xuất hiện khi bật lại V2. Tránh để hai editor sửa song song cùng một hồ sơ trong quá trình chuyển giao. Không ghi ngược snapshot V2 lên Firestore khi rollback.

## Phạm vi kiểm thử nghiệm thu

Ngày 29/11/2026, bộ test Educational Content V2 đạt **29/29**. Kiểm thử Chrome chạy riêng cho V2 và rollback. Đã xác minh giữ nháp khi nhận HTTP 503, lưu lại thành công, tìm không dấu và reset URL. Migration CLI cũng kiểm tra bản backup SQLite trước khi ghi thêm record mới, sau đó mở backup ở chế độ chỉ đọc để đối chiếu.

Để đối chiếu dữ liệu đã nhập mà không ghi, dùng `npm.cmd run education:migrate -- albums.json --compare-local pilot.sqlite`. Khi áp dụng vào DB local hiện có với record mới, CLI dùng SQLite Backup API tạo bản sao cùng thư mục và in đường dẫn trong `backupFile`.

Lệnh tái hiện trên Windows:

```powershell
npm.cmd run test:education
npm.cmd run test:rnd
node tests/education-browser.mjs
node tests/education-browser.mjs --legacy
$env:VITE_EDUCATION_V2='true'
npm.cmd run build
npm.cmd run typecheck
```

Bộ test Node chạy với SQLite cục bộ. Browser chạy Chrome headless, profile tạm, chặn tài nguyên mạng ngoài và dùng fixture Firebase. Các ID dưới đây chỉ kết luận trên dữ liệu thử. Tên file có tiền tố `tests/education-`. Bộ kiểm thử R&D hiện có đạt 24/24.

| ID | Kết quả local | Đối chiếu |
|---|---|---|
| AC-01 | Đạt trên fixture | Hai album, ba project, số theo album và thứ tự member khớp. Đối chiếu toàn bộ project gốc, steps, URL, BOM và lesson. V1 được mở lại trên seed ứng dụng. |
| AC-02 | Đạt | Trùng tên, placeholder, thời lượng sai, raw và ID còn nguyên. Chạy CLI hai lần kiểm tra idempotency. Thay nguồn cùng ID báo lỗi. |
| AC-03 | Đạt | Hai variant độc lập ghim cùng lõi, đổi tên lõi giữ mã và reference. Nhân bản lõi độc lập cần lý do. |
| AC-04 | Đạt trên quan hệ | Gắn một variant vào hai collection, bỏ một membership và kiểm tra record còn. Program ghim revision độc lập với collection. |
| AC-05 | Đạt trên bộ lọc | Tìm có/không dấu, đối tượng, kênh, trạng thái, phút và reset. Trạng thái lọc trong fragment của URL. |
| AC-06 | Đạt | Lưu nháp tối thiểu, đóng/mở lại SQLite và trình duyệt, hiển thị mục thiếu. |
| AC-07 | Đạt | API từ chối thiếu an toàn, kiểm chứng và rà độc lập. Form hiển thị trường thiếu và lỗi server. |
| AC-08 | Đạt | Tạo draft sau duyệt. Truy vấn nhân viên tiếp tục trả dữ liệu của revision đã duyệt. |
| AC-09 | Đạt | Lõi v2 được duyệt; variant trả cờ cần rà và vẫn trỏ đúng ID revision v1. |
| AC-10 | Đạt | Gọi HTTP không có phiên hoặc chỉ có quyền xem bị từ chối. Kiểm tra lọc draft, tư liệu riêng và quyền giá vốn phía máy chủ. |
| AC-11 | Đạt | Hai HTTP request cùng version chỉ một lệnh thành công. Chrome nhận lỗi lưu giả lập, giữ chữ đang nhập, lưu lại và mở lại đúng nội dung. |
| AC-12 | Đạt | Tính theo trẻ/nhóm/ca, thiết bị dùng lại, chồng gói và vật tư rời, chi phí chưa biết; tồn kho fixture giữ nguyên. |
| AC-13 | Đạt | Archive chặn chọn mới, giữ lịch sử. Restore tạo nháp mới từ nội dung cũ. UI yêu cầu lý do/xác nhận. |
| AC-14 | Đạt | Chrome kiểm tra preview nhân viên, màn hình rộng 390px, ảnh hỏng có fallback, bước và phần an toàn. |
| AC-15 | Đạt | Đi qua tab thật của App gồm Nội dung GD → Kho → Elearning → Nội dung GD. Kiểm tra liên kết bài học và tên giáo cụ ở fixture. |
| AC-16 | Đạt | Ba slot ghim, 45 phút hoạt động, 9 phút chuyển, 10 phút mở đầu/thu dọn, tổng 64. Từ chối thêm legacy chưa duyệt. |
| AC-17 | Đạt | Snapshot có tùy chỉnh riêng; mẫu giữ nguyên. Phản hồi phải tham chiếu revision thuộc lần chạy. |
| AC-18 | Đạt | Cho slot chạy đồng thời, cảnh báo thiếu nguồn lực và lệch tổng phút, giữ nguyên số tồn. |
| AC-19 | Đạt | Sau đình chỉ, chạy mới bị chặn; chương trình hiển thị cảnh báo và snapshot cũ vẫn đọc được. |
| AC-20 | Đạt trên API | Xuất đúng scope, từ chối nháp, tư liệu riêng và truy cập partner ngoài quyền. Chỉ trường trong danh sách duyệt được trả về; thu hồi có hiệu lực khi đọc lại. |
| AC-21 | Đạt | Agent gửi đề xuất có nguồn; người duyệt quyết định; audit có actor và revision approved giữ nguyên. |
| AC-22 | Đạt local | CLI dry-run không ghi; chạy lại giữ dữ liệu mới. Browser tắt flag và mở trang thư viện legacy. |

## Vấn đề còn lại trước nghiệm thu vận hành

1. **Danh tính và hạ tầng.** Repository chưa cung cấp cấu hình cổng định danh production và ổ đĩa bền cho dịch vụ Node. Firebase Auth ẩn danh của ứng dụng hiện tại không chứng minh người dùng đang mang quyền duyệt. Chưa bật V2 cho tài khoản thật. SQLite local cần một tiến trình dịch vụ có volume bền, hoặc chuyển adapter sang backend được tổ chức duyệt trước khi chạy nhiều instance.
2. **Dữ liệu và bằng chứng thực tế.** Hai hồ sơ pilot là nháp. Chưa có kiểm kê DB production, kết quả R&D dạy thử, xác nhận người vận hành, quyền tư liệu thật hoặc giá chính thức. Các test tự động tạo quyết định giả lập và gói đoàn dùng trong test. Chưa thể kết luận thời gian tìm kiếm, hiệu quả triển khai hoặc giá trị thương mại thực.
3. **Tích hợp vận hành.** Liên kết sự kiện/lớp dùng đúng ID và snapshot. Danh mục backend đi qua bản xuất whitelist. Việc cập nhật tự động danh mục này từ hệ thống thật, đối soát thay đổi sau migration, xác nhận chính sách từ Tài chính/Sale và có bên nhận dữ liệu web/đối tác thật cần làm khi có môi trường tích hợp được duyệt.
4. **Kiểm tra toàn repo.** Bản build V2 thành công, Vite còn cảnh báo kích thước bundle và import động/tĩnh. Typecheck toàn ứng dụng còn 66 lỗi ở App, AccessManager, Dashboard, EventManager, OrderManager, ReportManager, SalesManager; lỗi thuộc các vùng nghiệp vụ hiện có. Không có lỗi được báo ở file components/education. Không có script lint trong package manifest.
5. **Giới hạn kiểm chứng.** Kiểm thử giao diện dùng fixture. Không chạy đo tải, kiểm thử hạ tầng đa instance hay thử nghiệm với người sử dụng cuối. Tránh coi số test đạt là phê duyệt nội dung hoặc phê duyệt đưa hệ thống lên production.
